# churchtools-mcp-server

An MCP server for ChurchTools that bundles ChurchTools API documentation at build time and exposes tools for:

- querying a configured ChurchTools instance with a login token
- creating ChurchTools calendar appointments with explicit calendar selection
- searching the bundled OpenAPI spec and inspecting operations
- searching bundled ChurchTools internal rights documentation
- searching ChurchTools Academy and reading Academy articles
- giving the model reusable prompt-based workflows for investigation, API validation, and rights checks

## Features

- Build-time ingestion of `../churchtools/docs/openApi/openapi.yaml`
- Build-time download of `https://academy-assets.church.tools/system/runtime/authdoc.html`
- Live API calls against a configured ChurchTools instance using `Authorization: Login <token>`
- Calendar appointment creation that asks which ChurchTools calendar to use when no `calendarId` is supplied
- Live ChurchTools Academy search via BetterDocs
- Static MCP resources for bundled docs and server configuration
- Prompt templates that act like reusable ChurchTools investigation skills
- Modular TypeScript structure so new tools and resources can be added without touching the transport layer

## Configuration

The server reads its configuration from environment variables:

- `CHURCHTOOLS_BASE_URL` - your ChurchTools base URL, for example `https://example.church.tools`
- `CHURCHTOOLS_LOGIN_TOKEN` - a ChurchTools login token used as `Authorization: Login <token>`
- `CHURCHTOOLS_ACADEMY_LOCALE` - optional, defaults to `de`
- `CHURCHTOOLS_ANONYMIZE_PERSONAL_DATA` - optional, defaults to `true`; set to `false` to pass live API responses through without anonymizing person and address data
- `CHURCHTOOLS_ANONYMIZE_POSTAL_CODES` - optional, defaults to `true`; set to `false` to preserve original postal codes (`zip`, `plz`, `postalCode`) for geographic analysis while anonymizing names and street addresses
- `CHURCHTOOLS_ANONYMIZE_FINANCE_AMOUNTS` - optional, defaults to `true`; set to `false` to preserve numeric and string financial amounts (`amount`, `balance`, `budget`) for accounting and budget analysis while anonymizing donator names and notes

When anonymization is enabled, live API responses (including JSON errors and calendar responses) are sanitized on the MCP layer before they are returned to the model:

- Known person, address, and finance records receive synthetic values. Financial names are masked rather than assumed to be non-personal.
- Credential fields, including arrays and objects, are redacted before recursive traversal. Numeric and container-valued contact fields are also redacted.
- Unclassified string values are fully redacted, not scanned only for email addresses. This intentionally hides potentially harmless labels, descriptions, calendar names, and other text too. Known structural fields in recognized records and setting metadata retain their existing policies.
- Response-body URL/URI fields are replaced entirely; no original path, query, or fragment is retained. The request URL and HTTP status text are not echoed. Response headers are limited to a normalized content type.
- Free-text dictionary keys containing spaces, punctuation, or non-ASCII characters are replaced. Identifier-like field names, numeric keys, IDs, booleans, and most numeric values remain visible. This is not a guarantee against personal data encoded in field names or other structural values.

`Set-Cookie` headers are removed even when anonymization is disabled. Disabling personal-data anonymization otherwise passes the original API body and metadata through. Calendar creation never returns a copy of its request body, regardless of anonymization settings.

Person search filters are unavailable while anonymization is enabled because server-side matching against cleartext personal data would provide an inference oracle. Group `members` and `memberids` routes allow only documented listing controls (pagination, IDs, roles, status, membership dates, ordering, selected fields, and includes); name, comment, person-field, and custom-field filters are blocked before the HTTP request. Global `GET /search` requests remain available when `domain_types[]` explicitly contains only `group`, `song`, `wiki_page`, or `action`.

Requests must remain on the configured origin and target exactly `/api` or a child of `/api/` after URL normalization. Encoded separators and nested path encoding are rejected. Redirects are returned as responses and are never followed automatically.

## Privacy Disclaimer

This project anonymizes sensitive data on a best-effort basis only. It is designed to reduce exposure of personal and other sensitive data to LLMs, but it cannot guarantee complete protection in every response shape or free-text field.

You remain responsible for assessing whether the software is appropriate for your privacy and compliance requirements. See [DISCLAIMER.md](file:///Users/narnitz/work/churchtools-mcp-server/DISCLAIMER.md) for the full privacy and liability disclaimer.

## Run From Npm

Published usage:

```bash
npx -y churchtools-mcp-server
```

Inside the repository after building:

```bash
npm run churchtools-mcp-server
```

## MCP Client Example

```json
{
  "mcpServers": {
    "churchtools": {
      "command": "npx",
      "args": ["-y", "churchtools-mcp-server"],
      "env": {
        "CHURCHTOOLS_BASE_URL": "https://example.church.tools",
        "CHURCHTOOLS_LOGIN_TOKEN": "your-login-token",
        "CHURCHTOOLS_ACADEMY_LOCALE": "de",
        "CHURCHTOOLS_ANONYMIZE_PERSONAL_DATA": "true",
        "CHURCHTOOLS_ANONYMIZE_POSTAL_CODES": "true",
        "CHURCHTOOLS_ANONYMIZE_FINANCE_AMOUNTS": "true"
      }
    }
  }
}
```

## Development

Install dependencies:

```bash
npm install
```

Build the generated documentation bundle and the server:

```bash
npm run build
```

Run type-checking:

```bash
npm run check
```

Run unit tests and synthetic MCP/localhost HTTP regression tests (no live ChurchTools credentials or writes):

```bash
npm test
```

## Build-Time Inputs

By default, `npm run build` expects the ChurchTools monorepo to exist next to this repository. It fetches `origin/master` without changing the repository's current branch or working tree, then reads the OpenAPI document directly from that fetched revision:

```text
../churchtools @ FETCH_HEAD:docs/openApi/openapi.yaml
```

If the repository is somewhere else, override its location with:

```bash
CHURCHTOOLS_REPOSITORY=/absolute/path/to/churchtools npm run build
```

To skip the Git update and use a specific file instead, override the source with:

```bash
CHURCHTOOLS_OPENAPI_SOURCE=/absolute/path/to/openapi.yaml npm run build
```

The rights document source can also be overridden if needed:

```bash
CHURCHTOOLS_AUTHDOC_URL=https://academy-assets.church.tools/system/runtime/authdoc.html npm run build
```

## Exposed MCP Capabilities

### Tools

- `churchtools_api_request`
- `churchtools_create_calendar_appointment`
- `churchtools_search_api`
- `churchtools_get_api_operation`
- `churchtools_search_rights`
- `churchtools_get_rights_feature`
- `churchtools_search_academy`
- `churchtools_read_academy_article`

### Resources

- `churchtools://config/server`
- `churchtools://docs/openapi.yaml`
- `churchtools://docs/openapi-index.json`
- `churchtools://docs/auth-rights.md`
- `churchtools://docs/auth-rights.html`

### Prompt Workflows

- `churchtools_investigate_problem`
- `churchtools_validate_api_shape`
- `churchtools_check_permissions`
