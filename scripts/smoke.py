#!/usr/bin/env python3
"""End-to-end smoke test over HTTP against a running API and agents service.

Standard library only. Exits 0 when every step passes and 1 on the first failure.

Settings (flag, then environment variable, then default):
  --api / SMOKE_API_URL        API base URL           (default http://127.0.0.1:8000)
  --widget-key / BD_WIDGET_KEY widget key             (default: change-me-widget-key)
  --email / SMOKE_OWNER_EMAIL  owner email            (default: owner@example.test)
  --password / SMOKE_OWNER_PASSWORD owner password    (default: password)
  --service-token / BD_SERVICE_TOKEN service token    (default: change-me-service-token)

Prefer the environment variable for the service token: a flag shows up in the process list.
Secrets and passwords are never printed.

What a run changes: it resets the paper trading account (the API allows 3 resets per hour), and books one
small paper trade under the agent name "smoke". It keeps one withdrawn proposal for the client "Smoke test", because
sent proposals are never deleted. The agent it switches off is put back as it was.
"""
import argparse
import http.client
import io
import json
import os
import secrets
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile


class SmokeFailure(Exception):
    pass


class Client:
    def __init__(self, base):
        self.base = base.rstrip("/")

    def request(self, method, path, body=None, token=None, query=None, raw=False, service=None, document=None):
        url = self.base + path
        if query:
            url += "?" + urllib.parse.urlencode(query)
        headers = {"Accept": "application/json"}
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        if token:
            headers["Authorization"] = "Bearer " + token
        if service:
            headers["X-Service-Token"] = service
        if document:
            headers["X-Document-Token"] = document
        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                payload, status, hdrs = res.read(), res.status, res.headers
        except urllib.error.HTTPError as e:
            payload, status, hdrs = e.read(), e.code, e.headers
        except urllib.error.URLError as e:
            raise SmokeFailure(f"cannot reach {self.base}: {e.reason}")
        except (OSError, http.client.HTTPException) as e:  # timeout or a dropped connection
            raise SmokeFailure(f"no answer from {self.base}: {type(e).__name__}")
        if raw:
            return status, payload, hdrs
        try:
            parsed = json.loads(payload) if payload else None
        except ValueError:
            parsed = None
        return status, parsed, hdrs


def check(cond, message):
    if not cond:
        raise SmokeFailure(message)


def expect(status, wanted, what):
    wanted = wanted if isinstance(wanted, (list, tuple)) else [wanted]
    check(status in wanted, f"{what}: expected HTTP {'/'.join(map(str, wanted))}, got {status}")


def run(args):
    c = Client(args.api)
    key = args.widget_key
    run_id = secrets.token_hex(4)
    steps = []

    def step(name):
        def deco(fn):
            steps.append((name, fn))
            return fn
        return deco

    state = {}

    @step("widget config")
    def _():
        s, b, _h = c.request("GET", "/api/widget/config", query={"key": key})
        expect(s, 200, "widget config")
        check(b and b.get("business_name"), "widget config has no business_name")
        s, _b, _h = c.request("GET", "/api/widget/config", query={"key": "wrong-" + run_id})
        expect(s, 403, "widget config with wrong key")

    @step("chat is answered from the knowledge base")
    def _():
        state["sess_ok"] = "smoke-ok-" + run_id
        s, b, _h = c.request("POST", "/api/chat", {
            "key": key, "session_id": state["sess_ok"],
            "message": "Hoe werkt de goedkeuring van antwoorden?"})
        expect(s, 200, "chat answer")
        check(b.get("status") == "answered", f"expected status answered, got {b.get('status')!r}")
        check(b.get("reply"), "answered chat has an empty reply")

    @step("refund chat is handed off")
    def _():
        state["sess"] = "smoke-refund-" + run_id
        s, b, _h = c.request("POST", "/api/chat", {
            "key": key, "session_id": state["sess"], "message": "Ik wil mijn geld terug"})
        expect(s, 200, "refund chat")
        check(b.get("status") == "handoff", f"expected status handoff, got {b.get('status')!r}")
        check(b.get("show_handoff_form") is True, "handoff chat should ask for the handoff form")
        state["conv"] = b["conversation_id"]

    @step("handoff form")
    def _():
        s, b, _h = c.request("POST", f"/api/chat/{state['conv']}/contact", {
            "key": key, "session_id": state["sess"], "name": "Smoke Handoff",
            "email": f"smoke-handoff-{run_id}@example.test", "consent": True})
        expect(s, 200, "handoff form")
        check(b.get("ok") is True, "handoff form did not return ok")

    @step("contact form")
    def _():
        state["contact_email"] = f"smoke-contact-{run_id}@example.test"
        s, b, _h = c.request("POST", "/api/contact", {
            "name": "Smoke Contact", "email": state["contact_email"],
            "message": f"Smoke test bericht {run_id}", "consent": True})
        expect(s, 201, "contact form")
        check(b.get("ok") is True, "contact form did not return ok")

    @step("owner token login")
    def _():
        s, b, _h = c.request("POST", "/api/auth/token", {
            "email": args.email, "password": args.password, "device_name": "smoke-" + run_id})
        expect(s, 200, "owner login")
        check(b and b.get("token"), "login returned no token")
        state["token"] = b["token"]
        s, b, _h = c.request("GET", "/api/me", token=state["token"])
        expect(s, 200, "/api/me")

    @step("pending chat_handoff action is listed")
    def _():
        found = None
        for page in range(1, 11):
            s, b, _h = c.request("GET", "/api/actions", token=state["token"],
                                 query={"status": "pending", "page": page})
            expect(s, 200, "list actions")
            for a in b.get("data", []):
                if a.get("type") == "chat_handoff" and \
                        (a.get("payload") or {}).get("conversation_id") == state["conv"]:
                    found = a
                    break
            if found or page >= b.get("last_page", 1):
                break
        check(found, f"no pending chat_handoff for conversation {state['conv']}")
        state["action"] = found["id"]

    @step("approve handoff, owner reply reaches the chat")
    def _():
        text = f"Smoke antwoord van de eigenaar {run_id}"
        s, b, _h = c.request("POST", f"/api/actions/{state['action']}/approve",
                             {"text": text}, token=state["token"])
        expect(s, 200, "approve action")
        s, b, _h = c.request("GET", f"/api/chat/{state['conv']}/messages",
                             query={"key": key, "session_id": state["sess"], "after_id": 0})
        expect(s, 200, "chat messages")
        owner_msgs = [m for m in b.get("data", []) if m.get("role") == "owner"]
        check(any(text in m.get("text", "") for m in owner_msgs),
              "owner reply did not appear in the chat poll")
        s, _b, _h = c.request("POST", f"/api/actions/{state['action']}/approve",
                              {"text": "again"}, token=state["token"])
        expect(s, 409, "approving twice")

    @step("stats shape")
    def _():
        s, b, _h = c.request("GET", "/api/stats", token=state["token"])
        expect(s, 200, "stats")
        for k in ("generated_at", "today", "rates", "daily", "actions", "top_unanswered"):
            check(k in b, f"stats missing '{k}'")
        for k in ("chats", "answered", "handed_off", "contact_forms",
                  "pending_actions", "pending_older_than_24h"):
            check(k in b["today"], f"stats.today missing '{k}'")
        check(len(b["daily"]) == 14, f"stats.daily should have 14 entries, has {len(b['daily'])}")
        check(b["today"]["chats"] >= 2, "stats.today.chats should count this run's chats")
        check(b["today"]["contact_forms"] >= 1, "stats.today.contact_forms should count the contact form")
        for k in ("pending", "done", "rejected"):
            check(k in b["actions"], f"stats.actions missing '{k}'")

    @step("forms inbox shows the handoff and the contact form")
    def _():
        s, b, _h = c.request("GET", "/api/forms", token=state["token"], query={"q": run_id})
        expect(s, 200, "forms list")
        check("counts" in b, "forms list has no counts")
        rows = b.get("data", [])
        handoff = [r for r in rows if r.get("form") == "handoff" and r.get("conversation_id") == state["conv"]]
        contact = [r for r in rows if r.get("form") == "contact" and r.get("email") == state["contact_email"]]
        check(handoff, "handoff form not found in /api/forms")
        check(contact, "contact submission not found in /api/forms")
        check(handoff[0].get("status") == "answered",
              f"handoff form should be answered after approval, is {handoff[0].get('status')!r}")

    @step("export forms as xlsx")
    def _():
        s, body, h = c.request("GET", "/api/exports/forms", token=state["token"], raw=True)
        expect(s, 200, "export forms")
        check(body[:2] == b"PK", "export does not start with PK (not a zip/xlsx)")
        ctype = h.get("Content-Type", "")
        check("spreadsheetml.sheet" in ctype, f"unexpected Content-Type {ctype!r}")
        check(".xlsx" in h.get("Content-Disposition", ""), "Content-Disposition has no .xlsx filename")
        try:
            with zipfile.ZipFile(io.BytesIO(body)) as z:
                names = z.namelist()
        except zipfile.BadZipFile:
            raise SmokeFailure("export is not a valid zip file")
        check(any(n.startswith("xl/worksheets/") for n in names), "xlsx has no worksheet")
        s, _b, _h = c.request("GET", "/api/exports/nonsense", token=state["token"])
        expect(s, 422, "export with unknown type")

    @step("viewer cannot export")
    def _():
        email = f"smoke-viewer-{run_id}@example.test"
        pw = secrets.token_urlsafe(18) + "aA1"  # strong, never printed
        s, b, _h = c.request("POST", "/api/users", {
            "name": "Smoke Viewer", "email": email, "password": pw, "role": "viewer"},
            token=state["token"])
        expect(s, 201, "create viewer")
        state["viewer_id"] = b["data"]["id"]
        s, b, _h = c.request("POST", "/api/auth/token", {
            "email": email, "password": pw, "device_name": "smoke-viewer"})
        expect(s, 200, "viewer login")
        state["viewer_token"] = b["token"]
        s, _b, _h = c.request("GET", "/api/exports/forms", token=state["viewer_token"])
        expect(s, 403, "viewer export")

    @step("company map has 8 departments")
    def _():
        s, b, _h = c.request("GET", "/api/company", token=state["token"])
        expect(s, 200, "company")
        for k in ("tools", "claude", "departments", "knowledge"):
            check(k in b, f"company missing '{k}'")
        count = len(b["departments"])
        check(count == 8, f"expected 8 departments, got {count} (run: php artisan blackdivision:sync-company)")
        total = sum(d["total"] for d in b["departments"])
        check(total == b["claude"]["agents_total"], "the agents per department do not add up to agents_total")
        state["departments"] = [d["key"] for d in b["departments"]]

    @step("owner switches an agent off and on, a viewer cannot")
    def _():
        # Not locked and not running, so the toggle never touches the live chat or the trading desk.
        agent = None
        for key_ in state["departments"]:
            s, b, _h = c.request("GET", f"/api/departments/{key_}", token=state["token"])
            expect(s, 200, f"department {key_}")
            agent = next((a for a in b["agents"] if not a["locked"] and a["status"] == "ready"), None)
            if agent:
                break
        check(agent, "no agent found that is not locked and not running")
        path, before = f"/api/agents/{agent['key']}", agent["enabled"]
        s, _b, _h = c.request("PATCH", path, {"enabled": not before}, token=state["viewer_token"])
        expect(s, 403, "viewer switches an agent")

        state["agent_restore"] = (path, before)  # cleanup puts it back if anything below fails
        for wanted in (not before, before):
            s, b, _h = c.request("PATCH", path, {"enabled": wanted}, token=state["token"])
            expect(s, 200, "switch agent")
            s, b, _h = c.request("GET", path, token=state["token"])
            expect(s, 200, "agent detail")
            check(b["agent"]["enabled"] is wanted, f"{agent['key']} should have enabled={wanted}")
        del state["agent_restore"]

    @step("paper account is 10,000 euro after a reset")
    def _():
        s, _b, _h = c.request("POST", "/api/trading/reset", token=state["token"])
        check(s != 429, "trading reset: the API allows 3 resets per hour, try again later")
        expect(s, 200, "trading reset")
        s, b, _h = c.request("GET", "/api/trading", token=state["token"])
        expect(s, 200, "trading")
        account = b["account"]
        for k, wanted in (("currency", "EUR"), ("cash", "10000.00"), ("equity", "10000.00"), ("pnl_total", "0.00")):
            check(account[k] == wanted, f"account.{k} should be {wanted} after a reset, is {account[k]!r}")
        check(b["positions_open"] == [], "there are still open positions after a reset")
        check(b["disclaimer"] == "Papier, geen echt geld, geen advies", "the paper disclaimer is missing")

    # A made-up trade with round numbers, booked under "smoke" so it stands out in the trade log.
    trade = {"agent": "smoke", "pair": "BTC/EUR", "side": "long", "size": "0.01", "entry_price": "50000",
             "stop_price": "49000", "fee": "1.25", "reason": "Smoke test " + run_id}

    @step("paper position without a stop is rejected")
    def _():
        s, _b, _h = c.request("POST", "/api/service/trading/positions", trade)
        expect(s, 401, "open position without a service token")
        no_stop = {k: v for k, v in trade.items() if k != "stop_price"}
        s, b, _h = c.request("POST", "/api/service/trading/positions", no_stop, service=args.service_token)
        check(s != 401, "the service token was refused; set BD_SERVICE_TOKEN to the value in api/.env")
        expect(s, 422, "open position without a stop")
        check("stop_price" in b.get("errors", {}), "the 422 does not name stop_price")

    @step("paper position opens and closes, P&L includes both fees")
    def _():
        s, b, _h = c.request("POST", "/api/service/trading/positions", trade, service=args.service_token)
        expect(s, 201, "open position")
        state["position"] = f"/api/service/trading/positions/{b['id']}"
        close = {"exit_price": "50500", "fee": "1.2625", "reason": "Smoke test " + run_id}
        s, b, _h = c.request("PATCH", state["position"], close, service=args.service_token)
        expect(s, 200, "close position")
        path = state.pop("position")
        # gross (50500 - 50000) x 0.01 = 5.00, minus 1.25 to open and 1.2625 to close
        check(b["data"]["status"] == "closed", "the position is not closed")
        check(b["data"]["pnl"] == "2.4875", f"P&L should be 2.4875 after both fees, is {b['data']['pnl']!r}")
        s, _b, _h = c.request("PATCH", path, close, service=args.service_token)
        expect(s, 409, "closing twice")
        s, b, _h = c.request("GET", "/api/trading", token=state["token"])
        expect(s, 200, "trading")
        # Cash is booked in whole cents, rounded down.
        check(b["account"]["cash"] == "10002.48", f"cash should be 10002.48, is {b['account']['cash']!r}")
        check(any(p["open_reason"] == trade["reason"] for p in b["positions_closed"]),
              "the closed position is not in the trade log")

    @step("proposal is fixed, the client opens it and gets the pdf")
    def _():
        own = {"token": state["token"]}
        price = {"name": "Smoke test", "unit": "once", "cents": 12345, "vat_bp": 2100, "is_active": True}
        s, _b, _h = c.request("PUT", "/api/prices/smoke_test", price, **own)
        expect(s, [200, 201], "price book")
        state["price"] = price
        s, b, _h = c.request("GET", "/api/clients", **own)
        expect(s, 200, "clients")
        client = next((x for x in b["data"] if x["company"] == "Smoke test"), None)
        if client is None:
            s, b, _h = c.request("POST", "/api/clients", {"company": "Smoke test", "contact_name": "Smoke",
                                                          "email": "smoke@example.test"}, **own)
            expect(s, 201, "new client")
            client = b["data"]
        s, b, _h = c.request("POST", f"/api/clients/{client['id']}/proposals",
                             {"items": [{"key": "smoke_test"}], "valid_days": 1}, **own)
        expect(s, 201, "draft proposal")
        state["proposal"] = path = f"/api/documents/{b['data']['uuid']}"
        s, b, _h = c.request("POST", path + "/send", **own)
        expect(s, 200, "fix proposal")
        link = b["data"]["token"]
        s, b, _h = c.request("GET", "/api/public/document", document=link)
        expect(s, 200, "client opens the link")
        check(b["data"]["content"]["totals"]["once"] == {"net": 12345, "vat": 2592, "gross": 14937}, "wrong amounts")
        s, pdf, _h = c.request("GET", "/api/public/document/pdf", raw=True, document=link)
        expect(s, 200, "pdf")
        check(pdf[:5] == b"%PDF-" and len(pdf) > 3000, "the pdf is empty or not a pdf")
        s, _b, _h = c.request("POST", path + "/withdraw", **own)
        expect(s, 200, "withdraw")
        state.pop("proposal")
        s, _b, _h = c.request("GET", "/api/public/document", document=link)
        expect(s, 404, "a withdrawn link")

    failed = None
    try:
        for name, fn in steps:
            started = time.time()
            try:
                fn()
            except SmokeFailure as e:
                print(f"FAIL  {name}: {e}")
                failed = name
                break
            except (KeyError, TypeError, AttributeError) as e:
                print(f"FAIL  {name}: unexpected response shape ({type(e).__name__}: {e})")
                failed = name
                break
            print(f"PASS  {name} ({time.time() - started:.1f}s)")
    finally:
        def cleanup(what, ok, *request, **kwargs):
            """One cleanup call; a failure is reported and never stops the next one."""
            try:
                status = c.request(*request, **kwargs)[0]
            except SmokeFailure as e:
                status = str(e)
            if status not in ok:
                print(f"WARN  cleanup: {what} failed ({status})")

        # A position left open by a failed step: close it flat. 409 means it was closed after all.
        if state.get("position"):
            cleanup("close the smoke position", (200, 409), "PATCH", state["position"],
                    {"exit_price": "50000", "fee": "0", "reason": "Smoke test opgeruimd"}, service=args.service_token)
        if state.get("agent_restore"):
            path, enabled = state["agent_restore"]
            cleanup(f"set {path} back to enabled={enabled}", (200,), "PATCH", path, {"enabled": enabled}, token=state["token"])
        if state.get("proposal"):
            cleanup("withdraw the smoke proposal", (200,), "POST", state["proposal"] + "/withdraw", token=state["token"])
        if state.get("price"):  # out of the price book again, so nobody can pick it
            cleanup("switch the smoke price off", (200,), "PUT", "/api/prices/smoke_test",
                    {**state["price"], "is_active": False}, token=state["token"])
        # Remove the temporary viewer so repeated runs leave the team list alone.
        if state.get("viewer_id"):
            cleanup("remove the smoke viewer", (200, 204), "DELETE", f"/api/users/{state['viewer_id']}", token=state["token"])
        # Last: log the owner out, so a run does not leave a 30-day owner token behind.
        if state.get("token"):
            cleanup("log out", (200, 204), "DELETE", "/api/auth/token", token=state["token"])

    if failed:
        print(f"\nSMOKE FAILED at: {failed}")
        return 1
    print(f"\nSMOKE OK: {len(steps)} steps passed")
    return 0


def main():
    p = argparse.ArgumentParser(description="End-to-end smoke test for the Black Division API.")
    p.add_argument("--api", default=os.environ.get("SMOKE_API_URL", "http://127.0.0.1:8000"),
                   help="API base URL (env SMOKE_API_URL)")
    p.add_argument("--widget-key", default=os.environ.get("BD_WIDGET_KEY", "change-me-widget-key"),
                   help="widget key (env BD_WIDGET_KEY)")
    p.add_argument("--email", default=os.environ.get("SMOKE_OWNER_EMAIL", "owner@example.test"),
                   help="owner email (env SMOKE_OWNER_EMAIL)")
    p.add_argument("--password", default=os.environ.get("SMOKE_OWNER_PASSWORD", "password"),
                   help="owner password (env SMOKE_OWNER_PASSWORD)")
    p.add_argument("--service-token", default=os.environ.get("BD_SERVICE_TOKEN", "change-me-service-token"),
                   help="service token (env BD_SERVICE_TOKEN, preferred over the flag)")
    args = p.parse_args()
    try:
        return run(args)
    except SmokeFailure as e:
        print(f"FAIL  {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
