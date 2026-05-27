# Versioning Policy

This package uses semantic versioning for the conformance runner:

- Patch releases fix runner bugs, test harness bugs, documentation, or reporting without changing the intended Aggregator Protocol interpretation.
- Minor releases add conformance assertions, profiles, fixtures, report fields, or support for newer compatible Aggregator Protocol drafts.
- Major releases may remove assertions, change assertion meaning, or target an incompatible Aggregator Protocol version.

The Aggregator Protocol version targeted by a release is recorded in release notes and should match the spec version expected by the assertion registry. Implementations should pin this package version in CI so conformance changes are reviewed deliberately.

When the protocol publishes a stable version, this repository should add a package metadata field or a generated report field that records the target protocol version explicitly.
