"""Turns a failure into a sentence a person can read. Written for the person, not the developer."""
from __future__ import annotations

import math
from typing import Any, Callable, Optional

from .errors import LodestoneError


def explain(err: Any, product: str = "the app", settings_hint: Optional[str] = None) -> str:
    generic = "Something went wrong talking to the AI provider. Try again in a moment."
    if not isinstance(err, LodestoneError):
        return generic
    d = err.detail
    own = bool(d.get("own_key"))
    settings = f" {settings_hint}" if settings_hint else ""
    kind = err.kind
    if kind == "slow":
        return "The AI is slow right now and did not answer in time. Try again in a minute."
    if kind == "auth":
        return (f"Your OpenRouter key was rejected. Double-check it{settings}, or remove it to use {product}'s shared AI."
                if own else f"{product}'s AI provider isn't configured correctly right now. This isn't something you can fix. Try again shortly.")
    if kind == "rate_limit":
        r = d.get("rate_limit")
        credit = (" If you add a little credit (even $1) on openrouter.ai, a very low-cost model will be used on your key whenever the free ones are busy."
                  if d.get("needs_credit") and own else "")
        k = r.kind if r else None
        when = f" It resets around {r.reset_at.strftime('%H:%M')} UTC." if r and r.reset_at else ""
        if k == "daily":
            lim = f" ({r.limit} requests)" if r and r.limit else ""
            head = (f"Your OpenRouter account has used its free-model allowance for today{lim}.{when} Adding a little credit on openrouter.ai raises it a lot, or try again tomorrow."
                    if own else f"{product}'s shared AI budget for today is used up. Try again after midnight UTC"
                    + (f", or add your own OpenRouter key{settings}" if settings_hint else "") + ".")
            return head + credit
        if k == "minute":
            return "Too many AI requests in a minute. Wait about a minute and try again." + credit
        if k == "upstream":
            return "The free AI models are busy right now: the provider behind them is limiting requests, not your key. Try again in a minute." + credit
        return ("OpenRouter is limiting requests for your key right now. This is often the free models being busy rather than your own limit, so try again in a minute."
                if own else f"{product}'s shared AI budget is under heavy load right now. Try again shortly"
                + (f", or add your own OpenRouter key{settings} to skip the wait" if settings_hint else "") + ".") + credit
    if kind == "withdrawn":
        return f"The AI models {product} uses just changed on the provider's side. Try again in a few minutes."
    if kind == "unavailable":
        return f"The AI provider is having issues right now, not {product}. Try again in a few minutes."
    if kind == "bad_output":
        return "The AI gave back something that couldn't be read. Try again; it usually works on a second attempt."
    if kind == "credit":
        return "The AI account has no credit for the backup model. Add a little credit and try again."
    if kind == "aborted":
        return "Cancelled."
    if kind == "budget":
        if d.get("scope") == "caller":
            return f"You've used your share of {product}'s AI for now, and the free models are busy. Try again later" + (f", or add your own OpenRouter key {settings_hint} to keep going" if settings_hint else "") + "."
        if d.get("scope") == "own-key":
            return f"Your own key has reached the spending limit you set{' ' + settings_hint if settings_hint else ''}, and the free models are busy. Raise the limit or try again later."
        return f"{product}'s AI budget for now is used up, and the free models are busy. Try again later" + (f", or add your own OpenRouter key {settings_hint} to keep going" if settings_hint else "") + "."
    if kind == "throttled":
        mins = max(1, math.ceil((d.get("retry_after_ms") or 60_000) / 60_000))
        return f"You've made a lot of requests in a short time. Try again in {'a minute' if mins == 1 else f'about {mins} minutes'}."
    if kind == "not_configured":
        return f"{product}'s AI isn't set up yet."
    return generic


_WHY = {
    "busy": "was busy", "slow": "was too slow", "down": "has been failing, so it was skipped", "withdrawn": "is no longer offered",
    "unavailable": "was unavailable", "bad_answer": "gave an answer that could not be used", "limit": "was held back by the spending limit", "refused": "refused the request",
}


def describe_answer(result: Any, name_of: Optional[Callable[[str], str]] = None) -> str:
    """A plain line to show under an answer: which model wrote it, and why the first choice did not. Show it every time, so people always
    know what answered. ``name_of`` turns a model id into the name you show; by default the maker's prefix and ":free" are taken off."""
    shorten = name_of or (lambda i: i[i.find("/") + 1:].removesuffix(":free"))
    mid = result.answered_by or result.model
    name = "a free model chosen by OpenRouter" if mid == "openrouter/free" else shorten(mid)
    if result.cached:
        return f"Saved answer, first written by {name}."
    if result.passed_over:
        return f"Answered by {name}. The first choice {_WHY[result.passed_over[0]['reason']]}."
    return f"Answered by {name}."
