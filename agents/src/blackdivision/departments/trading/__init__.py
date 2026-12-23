"""Paper trading desk: six agents (Risk, Exit, News, Entry, Scalper, Hedge) on public Kraken data.

Paper only. There is no broker, no account and no order endpoint anywhere in this package; every
network call goes through netguard.GuardedClient, which allows public market data and the configured
RSS feeds only. The ledger lives in Laravel (service API).
"""
