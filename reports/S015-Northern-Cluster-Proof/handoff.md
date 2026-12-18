# S015 / S015.1 · Northern Cluster · Option C

**Revision 002 · Architectural checkpoint `494e541dbec81d84399edc7e406ade03187a400c` · Presentation and print review only**

16 December 2026 · `feature/architectural-articulation` · Local HEAD `3bd9efd4b3ed14d0254ab48f865c84569e1677e8`. The two commits following the architectural checkpoint concern documentation. This proof remains separate from the active project.

## Location finding

The parcel comparison supports the **northern end at the right of this locator**. B1 sheet 02 says model north is to the left. The brief still identifies S015 as Southern Corner. Use Northern Cluster on these three sheets and the six comparison headers only. Preserve S015, S015.1, the original source names and the Northern `5012c4a1` and Southern `9071c4ff` cluster registrations. No other study has been renamed or reassigned.

- **Geographic evidence.** The [Miami-Dade County parcel layer](https://gisfs.miamidade.gov/mdarcgis/rest/services/MD_PA_PropertySearch/MapServer/1) returned [folio 01-3231-075-0010 in WGS84](https://gisfs.miamidade.gov/mdarcgis/rest/services/MD_PA_PropertySearch/MapServer/1/query?where=FOLIO%3D%270132310750010%27&outFields=FOLIO&returnGeometry=true&outSR=4326&f=json). The west edge runs approximately 28.5 ft west and 783.3 ft north from the southwest vertex to the start of the northwest corner. The southern boundary rises approximately 39.5 ft northward toward the bay. These are comparisons of shape and direction from the county map.
- **Model evidence.** Rhino's Site.3dm and Site for Cursor.3dm both have unset Earth anchor coordinates. The B1 site mesh in (X, −Z) has a west edge running 23.3 ft left and 836.2 ft up, with the opposite waterfront edge on the east. Its southern boundary rises 33.8 ft toward the bay. The county and model west edges differ in direction by about half a degree. Their extents differ, and the county map cannot establish exact survey control for this model.
- **Sheet registration.** The B1 transform sends decreasing site Z to the right and increasing X down the sheet. The studio occupies Z −2464.47 to −2419.24 ft within the B1 site range of −2564.78 to −1718.57 ft. The locator right end corresponds to larger Rhino Y. The study stays where it was drawn. Street and Biscayne Bay orient the key. A surveyed true-north bearing and any campus-wide correction remain open.
- **Footprint check.** Reversing the two locator scales and comparing the filled regions with the transformed Option C studio and both middle platforms gives mutual coverage within 0.005 ft. The differing area is below 0.009 ft² on either key. A small interior seam near F2 at local (−7.745, 3.803) accounts for about 0.0054 ft² in the horizontal mesh projection. The solid locator fills it. Confirm the joint during any future geometry review. No model repair was made.

## Print and package checks

| Item | Verification |
|---|---|
| Boards | All three sheets are 22 × 11 inches. Text, line breaks, color and type sizes match the supplied reference. The largest horizontal text position difference is 0.29 pt. Baselines, vector paths and raster artwork match. |
| Scale | Print at 100%. On the plan a 42.7 ft dimension measures 768.6 pt and the 3.8 ft stair width measures 68.4 pt. In section 42.7 ft measures 576.45 pt and the 1 ft floor depth measures 13.5 pt. The 20 ft bars measure 360 and 270 pt. The independent keys use 1 in to 170 ft and 1 in to 60 ft. |
| Editable files | Extract the entire ZIP. Keep Links beside the INDD and IDML files. All six layouts reopened in InDesign 2027 with the working links offline. Seven packaged graphics match the earlier study byte for byte. No relinks, missing fonts, overset text or opaque annotation backgrounds were found. Install licensed copies of Changeling Neo Regular, Arial Regular and Myriad Pro Regular on other machines. Fonts are excluded. |
| Exports | The plan uses vector art. Effective section and cutaway image resolutions are 309 and 408 ppi. Each 6600 × 3300 print PNG matched the corresponding PDF page at 300 ppi. Each WebP measures 3300 × 1650. |
| Technical record | All six page content streams match the supplied comparison. Relative to the original local comparison only the headers and 42 missing zero dash phases changed. Pages 2–5 rendered completely with MuPDF, PDFium and Poppler. Poppler reported fallback warnings for Symbol and ArialUnicode. The comparison uses Helvetica and Helvetica Bold. No missing content was found. |

## Scope and review

Keep the earlier [Option C model](../S015-Stair-Review/S015-Stair-Study.glb) and both earlier S015 sets intact. The cutaway omits obstructing overhead elements. The fabrication caption describes the studio setback. The F1 turn still projects over part of Bay 5. Both stairs intersect the ceiling, the lift and gallery arrivals remain obstructed, and independent exit routes and public discharge remain unverified. See technical pages 2–6 for the physical tests, seating, support and route findings.

No architectural approval is implied. All open decisions, N4 clearance and all Centralized grades remain pending. The master brief, models, Preview and prior boards remain unchanged. N008 has not begun.
