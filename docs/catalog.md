# Catalog interface

Use a stable internal id per product. Preserve all reference numbers as strings, including any leading zeros. Normalize case, spaces and hyphens for search only. Review conflicting fitment claims before publication.

## Example record

Synthetic example for integration tests.

```json
{"id":"sample-01","name":"Air Intake Hose","category":"Air Intake Hoses","makes":["Example Make"],"references":["DEMO-001"],"image":null}
```

Search for DEMO-001 and demo001. Both should return the same record. Selecting it twice should update the quantity in one quote line. Test invalid email, delivery failure and successful receipt before release.

See [API integration](API.md) for the HTTP routes, filters and quotation flow.
