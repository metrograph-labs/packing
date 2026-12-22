---
"@mark1russell7/packing": patch
---

New functions `phiFunction` and `packPhi`, and the strategy `phi-nlp`. `phiFunction` gives the phi-function of two shapes: above 0 when they are apart, 0 when they touch and below 0 when they overlap. `packPhi` packs rectangles, polygons and circles on a strip or in a fixed size: it lowers the height as a nonlinear program from many starts. No default uses them, and each old output stays the same.
