---
draft: false
title: "How to read a datasheet without missing the fine print"
tldr: "The number at the top is the range, not the accuracy. Three lines decide whether a datasheet applies to your case."
updated: "2026-12-30"
image: "/images/guides/reading-a-datasheet.webp"
relatedModels: ["a1", "b1"]
relatedApplications: ["constant-duty", "clean-process"]
seoTitle: "How to read a datasheet without missing the fine print"
seoDescription: "How to read a datasheet without missing the fine print: which figures carry conditions, how range differs from over-range, and the two values that decide fit but sit outside the headline table."
---

## Conditions attached to every number
Accuracy figures are quoted under a reference condition, often a stated ambient temperature, so check the footnote before comparing two models. In this catalogue A1 lists ±0.5% FS accuracy on a 0–1.6 MPa range, while B1 lists ±1.0% RD on a 0.5–10 m³/h flow range. FS and RD use different error bases, so identical-looking percentages are not directly interchangeable.

## Range, over-range and burst
Range is the measuring span used for normal duty, over-range is what the sensor survives without permanent damage, and burst is the point of destructive failure. Keep pressure or flow transients inside the over-range margin rather than sizing only for the nominal duty. If burst value is not stated on the sheet, treat it as a question for the manual rather than a number to estimate.

## What is not on the sheet
Mounting torque, seal material compatibility and warm-up time often sit in the manual rather than the headline table. For panel instruments such as C1, dimensions list both body size and cut-out (48 × 48 × 96 mm body, 45 × 45 mm cut-out). The cut-out requirement often decides fit on the panel more than the body dimension alone.

## Before ordering
Run a three-line check against the working point: confirm the accuracy condition and basis, verify over-range covers expected spikes, and confirm the manual exists for the exact model variant. Save that check with the model code so any later substitute is compared against the same working conditions.
