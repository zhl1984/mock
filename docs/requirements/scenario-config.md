# Scenario Configuration Requirements

## Goal

Provide a global scenario configuration list at `/scenario-config`.

## Data

`Scenario` contains `id`, `name`, `labelingType`, `description`, `labelList`, `ruleList`, `qualityId`, and `projectList`.

## Interaction

The first version displays searchable scenario records with pagination. Create, view, edit, copy, and delete buttons are visual entry points only.

## Acceptance

- The route uses the main layout and appears in the configuration menu.
- The list renders all scenario fields represented by the table, including related labels, quality plan, and projects.
- The summary card, data card, action icons, and standalone pagination follow the rule-center page pattern.
- Scoped internal class names use the `scp-` short prefix.
- Loading, empty, and failed states are represented.
- Scenario state is provided by a Pinia store and can be refreshed.
