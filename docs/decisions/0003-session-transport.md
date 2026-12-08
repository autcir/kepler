# 0003: Session transport

- **Status:** Proposed
- **Date:** 2026-12-08

## Context

The current API authenticates with a random bearer token. The web client keeps it in
`sessionStorage`, which clears when the tab closes but is readable by any script running on the
origin. Browser `EventSource` cannot send an `Authorization` header, so live run events cannot use
the same token without putting it in a URL.

## Decision

Adopt two transports for the same server-side session model:

- **Browser:** `HttpOnly`, `Secure`, `SameSite=Strict` cookie, with a CSRF token for state-changing
  requests. The token is never readable by JavaScript.
- **API clients:** `Authorization: Bearer <token>`, unchanged.

The session store keeps only hashes. Login sets the cookie and still returns a bearer token for
non-browser clients. Logout clears both. Live events authenticate with the cookie.

## Consequences

- CORS must allow credentials for the configured origin.
- The web client removes token storage and sends `credentials: 'same-origin'`.
- CSRF protection is required on POST, PATCH and DELETE.
- Rate limiting and an authentication audit log land with the same milestone.

Until this is accepted, the current bearer session is the supported transport and the web client
does not use server-sent events.
