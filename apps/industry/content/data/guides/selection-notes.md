---
draft: false
title: "How to read a model code before you order"
tldr: "A model code identifies the variant, while range, output and connection specs decide fit. Check those specs against the duty point before ordering."
updated: "2026-12-30"
image: "/images/guides/selection-notes.webp"
relatedModels: ["a1", "a2"]
relatedApplications: ["constant-duty", "cross-category"]
seoTitle: "How to read a model code before you order — field guide"
seoDescription: "How to use a model code together with its range, output and connection specs before ordering, with real catalogue comparisons between A1, A2, A3 and A5."
---

## Confirm the exact model entry
Start by locating the exact model entry and its status, rather than assuming similar codes behave the same. A1 and A2 both belong to category-a with 4–20 mA output and a G1/4 connection, yet they are separate entries with different ranges.

## Read range against the duty point
Read the range value in specs against your normal working point, not just the largest range available. A1 covers 0–1.6 MPa, A2 covers 0–10 MPa and A3 covers 0–60 MPa. Choosing A3 for a 1.5 MPa duty point adds headroom you do not use at the expense of useful span resolution.

## Match output to the control input
Open the output spec before assuming two models from the same family connect to the same PLC card. A5 shares category-a with A1 and A2, but lists a 0–10 V output where they list 4–20 mA. The controller input configuration, not the category label, decides signal compatibility.

## Verify connection and document the order
Check the connection thread or flange and the IP rating against the installation drawing before ordering. Record the chosen code together with its range and output values on the requisition sheet. That way procurement orders a verified specification set rather than only a short code.
