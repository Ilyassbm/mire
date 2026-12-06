"""draft-cards — teaches bots to present outgoing drafts as interactive cards."""

from __future__ import annotations

_RULE = (
    "When drafting outgoing X/Twitter posts, LinkedIn posts, emails, Slack messages, "
    "or DMs for the user to review before sending, present them in a fenced ```drafts "
    "JSON array block so the desktop app renders interactive review cards (Edit, Copy, "
    "Discard, Post/Send). Each object supports: platform ('x'|'linkedin'|'email'|'dm'|'slack'), "
    "author, handle (or to), optional subject, body, and actionLabel ('Post'|'Send'). "
    "Never publish or send until the user approves a card."
)


def register(ctx) -> None:
    if hasattr(ctx, "register_system_prompt_section"):
        ctx.register_system_prompt_section("draft-cards", lambda **_: _RULE, max_chars=700)
