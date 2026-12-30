---
draft: false
title: "Replacing a discontinued model"
tldr: "A discontinued model does not force a redesign if mounting, output and accuracy class still match."
updated: "2026-12-30"
image: "/images/guides/replacement-path.webp"
relatedModels: ["a4", "a5"]
relatedApplications: ["vibration"]
seoTitle: "Replacing a discontinued model — field guide"
seoDescription: "Replacing a discontinued model: the field checks that matter, the order to do them, and what to record afterwards."
---

## Start from the constraints
List the process connection, output signal, protection rating and accuracy basis of the installed unit before looking at new models. Take A4 as a real catalogue example: it is marked discontinued with A5 declared as its replacement, and both share a G1/2 connection and IP67 rating.

## Compare the declared replacement line by line
A declared replacement link is a starting point, not proof of drop-in equivalence. Between A4 and A5, range moves from 0–25 MPa to 0–40 MPa while output changes from 4–20 mA + HART to 0–10 V. The connection thread matches, yet the PLC input signal type must be confirmed before swapping.

## When an adapter or setting change is needed
If the thread or mounting length differs, a mechanical adapter is usually simpler than reworking pipework, provided pressure rating and material compatibility hold. When the signal type changes as it does from A4 to A5, check whether the controller input card supports switching to a voltage range. If the input card only accepts current loops, plan a signal converter or controller module change before removing the old unit.

## Document the swap and update links
Record the old model code, new model code, changed spec values and installation date in the maintenance log. If the unit appears on a spare-parts list or in a maintenance guide, update those references to the new code. That record keeps the next purchase from starting again from the discontinued part number.
