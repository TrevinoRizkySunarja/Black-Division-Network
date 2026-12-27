"""The Pilot: an automatic practice agent with fake money that only needs its settings.

`engine.step(state, settings, candles)` is pure: the live run and the trial run on old prices use the same function. Nothing here
can place an order; the prices come in through the desk's network guard. What the agent is told: INSTRUCTIONS.md.
"""
