# Security policy

## Supported source

OmniCapture Studio's actively developed desktop source is the 3.x line on `main`. The Microsoft Store is the recommended distribution and update channel. Earlier Python and native releases are retained as historical versions; security fixes are not guaranteed for them. The Store's installed version may differ from the source version.

## Reporting a vulnerability

Do not post exploit details, private logs, credentials, or recordings in a public issue.

- Start with [GitHub Security Advisories](https://github.com/rajvisual/OmniCapture/security/advisories). Use **Report a vulnerability** if private reporting is available.
- If it is unavailable, contact the maintainer privately through the contact information on [RajVisual's profile](https://github.com/rajvisual). If you cannot establish a private channel, open a public issue asking for a private contact method without disclosing vulnerability details.

Include the affected version, installation source, impact, reproducible steps and sanitized diagnostic information. Please allow time to investigate and coordinate disclosure. Response and patch timelines depend on severity and maintainer availability.

## Safer device use

- Authorize USB debugging only on computers and devices you trust.
- Avoid wireless debugging on public or untrusted networks; disable debugging when no longer needed.
- Keep your Windows app, Android device and FFmpeg up to date.
- Never share ADB identifiers, recordings, OAuth credentials, or tokens in issues.
- Only install the current app from the [official Microsoft Store listing](https://apps.microsoft.com/detail/9P73JF2RW3LZ?hl=en-us) or inspect and build source yourself.

For ordinary bugs or troubleshooting, use [GitHub Issues](https://github.com/rajvisual/OmniCapture/issues).
