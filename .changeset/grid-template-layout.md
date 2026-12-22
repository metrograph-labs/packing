---
"@mark1russell7/packing": patch
---

The adaptive grid layout of Jacobs 2003 (roadmap item k28). The function is standalone. No strategy and no default uses it.

This release raises the PATCH version: a new function. Before 1.0.0, a feature raises PATCH.

- The function `gridTemplateLayout`. It cuts a strip into pages, and gives each page a template of grid cells. A dynamic program chooses the templates, with the least sum of the costs of the pages.
- The function `gridTemplateRefusal` gives the reason that `gridTemplateLayout` refuses an input.
- The default style `GRID_TEMPLATES`: 10 templates on a grid of 6 by 6 tracks.
- The types `GridCell`, `GridTemplate`, `GridTemplateOptions`, `GridPage` and `GridTemplateResult`.
