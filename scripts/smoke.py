#!/usr/bin/env python3
"""End-to-end smoke test over HTTP against a running API and agents service.

Standard library only. Exits 0 when every step passes and 1 on the first failure.

Settings (flag, then environment variable, then default):
  --api / SMOKE_API_URL        API base URL           (default http://127.0.0.1:8000)
  --widget-key / BD_WIDGET_KEY widget key             (default: change-me-widget-key)
  --email / SMOKE_OWNER_EMAIL  owner email            (default: owner@example.test)
  --password / SMOKE_OWNER_PASSWORD owner password    (default: password)

Secrets and passwords are never printed.
"""
import argparse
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

    def request(self, method, path, body=None, token=None, query=None, raw=False):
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
        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                payload, status, hdrs = res.read(), res.status, res.headers
        except urllib.error.HTTPError as e:
            payload, status, hdrs = e.read(), e.code, e.headers
        except urllib.error.URLError as e:
            raise SmokeFailure(f"cannot reach {self.base}: {e.reason}")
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
        s, _b, _h = c.request("GET", "/api/exports/forms", token=b["token"])
        expect(s, 403, "viewer export")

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
        # Clean up the temporary viewer so repeated runs leave the team list alone.
        if state.get("viewer_id") and state.get("token"):
            try:
                c.request("DELETE", f"/api/users/{state['viewer_id']}", token=state["token"])
            except SmokeFailure:
                pass
        # Log the owner out again, so every run does not leave a 30-day owner token behind.
        if state.get("token"):
            try:
                c.request("DELETE", "/api/auth/token", token=state["token"])
            except SmokeFailure:
                pass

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
    args = p.parse_args()
    try:
        return run(args)
    except SmokeFailure as e:
        print(f"FAIL  {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
