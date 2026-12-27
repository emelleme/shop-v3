# Steadwell Form Base Layer Specification

**Version 1 · working draft for engineering and creator review**

**Pilot question** — Can a creator change the character while the drive system, electronics and project file stay usable?

The first experiment is a greeting. A rolling Roo-Roo approaches a visitor, pauses for a laugh and pulses his chest display on the beat. Jim “Jet” Neilson and Dieter Sturm guide the JET-A-ROO character, including how that pause feels. Steadwell proposes the rolling body and controls. In the second experiment, an RP1 greets the same visitor with a wave. The two projects share a design vocabulary and a storefront. Each uses its own motion hardware.

## 1. Scope and evidence

**MUST** identifies a condition for a v1 implementation. **SHOULD** identifies a default that can change with a recorded reason. The schemas define the interchange format. Hardware dimensions below describe a supplier board. Steadwell has yet to qualify a dock, mating part, electrical interface or complete assembly against this draft.

| Claim | Evidence required | Public wording |
| --- | --- | --- |
| Target selected | Valid project and explicit choice of foundation | Designed for exploration with a named platform |
| Prototype | Identified physical build, BOM revision, photos and bench log | Prototype under test |
| Compatible | Passed interface tests for the exact mating revisions, recorded in a published compatibility matrix | Compatible with the named revision and options |
| Available to order | Reviewed assets, approved listing, live shop product and fulfillment path | Configure the named SKU |

Compatibility and commercial availability are independent. A JSON validator cannot certify either one. This draft assigns no manufacturing rights, releases no CAD and makes no certification claim.

## 2. Layer 0 · motion controller

The small desktop and rolling targets use the [Seeed Studio XIAO Robot Board and Kit](https://wiki.seeedstudio.com/xiao_robot_kit_getting_started/). Treat these as supplier specifications. Record actual board, motor, servo and firmware revisions on each test article.

| Item | Reference configuration | Design implication |
| --- | --- | --- |
| Controller | XIAO ESP32-S3 Plus, up to 240 MHz, 8 MB PSRAM, 16 MB flash, Wi-Fi and BLE | Local control must tolerate a disconnected phone or network |
| Board | 65 × 72 × 10 mm nominal, two USB-C ports | Measure connectors, cable bends, switch access and fasteners separately |
| Supply | USB-C or 7.4 V nominal 2S pack, two-pin JST-PH 2.0 battery connector | Verify supply, polarity, protection, load and charging against the exact board documentation |
| Drive | Two GC9112 drivers, two 5 V DC channels, quadrature feedback, N20 motors | One independent drive channel per side in the first rolling test |
| Expression | Four PWM servo ports with 5 V supply and 3.3 V control, two FT1190M servos in the kit | Verify simultaneous peak load before adding ears, jaw or tail |
| Sensing | LSM6DS3TR-C IMU, Grove I²C, UART and RGB | Reserve channels per build and identify address or pin conflicts |

The board envelope does not define a mounting pattern. Four servo connectors do not establish the current budget. Keep price and stock in purchasing records. The controller MUST start with motion inhibited, require a deliberate enable, and return to an inhibited state on command loss, controller restart or a detected fault. Remote services MUST NOT be the sole means of stopping motion.

## 3. Layer 1 · Form Core Bus

The spine carries the controller and service openings. A character module can span both the neck and back so Roo-Roo's head and tail come off together. A second, neutral shell is the interchange test. The first build SHOULD use a passive tail and an inert sensor spacer. This isolates mechanical fit before powered accessories enter the test.

### Mechanical reference

Use millimetres and a right-handed frame. Put the origin on the spine mounting plane at the centre of its board-carrier pattern. Positive X points forward, Y left and Z up in the neutral pose. Record each dock's translation and rotation relative to this frame. Preserve origin and units in STEP, printable exports and simulation descriptions. Record any conversion to metres for URDF or GLB.

| Interface | Proposed arrangement | Evidence needed before freezing it |
| --- | --- | --- |
| B0 · carrier | M3 carrier grid with board-specific standoffs and removable battery access | Measure real hole centres, screw depth, keep-outs, ventilation and cable exits. Do not assume the PCB accepts M3 screws |
| H1 · head | Centred keyed neck ring with mechanical retention and optional locating magnets. Keep the sensor plane level | Record the swept head and ear volumes, clear field of view, retention and release force |
| T1 · back | Keyed dovetail or bayonet with mechanical load path. Reserve a spline for a later active tail | Test rear clearance, latch engagement, moment at the joint and stability under braking |
| C1 · chest | Removable phone or display cradle, separate from the spine latch | Check button access, capture, arm sweep, screen sightline and centre of mass with the heaviest supported device |

All four interfaces remain proposed. Select one T1 geometry after comparing fit samples. Publish a dimensioned drawing with tolerances, datum positions, fastener lengths, material and print orientation before accepting third-party attachments. Magnets and electrical contacts MUST NOT be the sole load path.

### Electrical boundary

H1 may eventually carry a protected 5 V accessory supply, ground and **one** declared data profile, I²C or UART. T1 begins unpowered. A later low-current identification or control contact MUST NOT supply actuator drive current without separate qualification. There is no assigned pin order. Keep contacts unpowered and disconnect power before changing modules in this revision.

For each proposed powered dock, record mating view, key direction, pin number, function, signal direction, logic level, idle state, current limit, transient demand, fault isolation and protocol settings. Validate logic levels independently of supply voltage. Include measured worst-case current, voltage drop and temperature with simultaneous drive, display, servo and sensor activity. An unknown module, missing profile or revision mismatch MUST keep accessory power and movement disabled. No hot swap, 360° coverage or four-motor support is claimed.

## 4. Layer 2 · foundation selection

A foundation describes **how the character occupies a space**. A family selects a hardware class. Pro is a full-size Walking family. Digital is also a valid starting point when the creator has selected no hardware.

| Studio choice | formFamily | baseLayer | basePlatform | First use |
| --- | --- | --- | --- | --- |
| Desktop | form-mini | xiao-robot-v1 | Seeed XIAO Robot Board | Stationary face with pan and tilt |
| Rolling | form-roll | xiao-robot-v1 | Seeed XIAO Robot Kit | Two driven wheels and a passive support, Roo-Roo study |
| Walking | micro-forms | micro-biped-v1 | Open Duck Mini v2 or Microduck | Small biped with its own servo system |
| Walking · Pro | partner-humanoids | roboparty-rp1 | RoboParty RP1 or RoboParty RP1 Pro | Full-size platform with its own controller |
| Digital | digital-forms | none | null | Browser avatar, optional voice profile |

The two walking references have independent mechanics and software. The micro-biped identifier groups targets for Studio filters only. It conveys no interchangeability. Four-wheel pods, active tails and additional walking bases need a reviewed profile before inclusion.

**Studio behavior.** Show “Design target · Seeed XIAO Robot Board” on Desktop and “Design target · Seeed XIAO Robot Kit” on Rolling, linked to the supplier guide. Use “Compatible with Steadwell Form Base Layer” only after qualification and link the test matrix. A generated duck, rover or humanoid shape does not select a physical kit by itself. Ask for the intended platform when several match. Default uncertain imports to Digital. Switching targets MUST preserve the original project, make a new draft and clear unsupported accessories and previous availability claims.

## 5. Layer 3 · portable Form Project

[Project schema](schemas/form-project-v1.schema.json) · [Gallery schema](schemas/form-gallery-v1.schema.json) · [Example files](examples/forms)

Both contracts use [JSON Schema Draft 2020-12](https://json-schema.org/draft/2020-12). Resolve the two schema IDs from the repository offline. They are identifiers, with no dependency on an HTTP endpoint. Use UTF-8. Reject unrecognized properties and versions. Preserve the original bytes on rejection and offer an export or a compatible reader.

| Project fields | Rules |
| --- | --- |
| schemaVersion, projectId, name | Version 1, stable opaque ID, optional display name. Assign a fresh ID when forking or importing over an existing ID |
| heartBadgeId, creatorAttribution | Default identity to null. Only bind a verified opaque account reference with consent. Keep character, contributor and integration credits in order |
| foundation, formFamily, baseLayer, basePlatform | Select one complete row from section 4. An unresolved design uses Digital |
| headType, sensorPack | XIAO may request round-display or animatronic heads and lidar-collar or dtof-ring sensing. Use none for omitted parts. Walking can request platform-native options only |
| prompt, colorway | Store the description up to 400 characters and the paint and trim names. Render as text. Review free text before sharing |
| meshRef, previewId | A package-relative models/*.glb path or null. Optional previewId identifies a local renderer preset. Never persist a blob URL or fetch an arbitrary URL |
| availability | digital describes an on-screen study even when a future base is selected. prototype requires the build evidence in section 1. A customer file cannot request purchase-ready |
| personality | Optional opaque coraProfileId and trellisFrameId references. No transcripts, credentials, voice samples or memory contents |

A standalone JSON file preserves design intent. Exact geometry requires the referenced GLB in the same package. Missing assets SHOULD produce a named placeholder with the prompt and credits intact. Reject paths outside the bundle, external buffers and unknown embedded dependencies. Apply size and geometry limits before rendering. Never run imported scripts or send imported data to motion hardware. A valid manifest does not authorize a motor command.

### Saving and migration

In this branch, [robotics.mjs](dist/robotics.mjs) owns mixed robot records and [app.mjs](dist/app.mjs) owns the separate Steadwellian builder, session and navigation. Keep the new serializer close to the robot records. Keep authentication and navigation in the shop.

1. Read `steadwell.robots.local.v2` with the existing v1 fallback. Leave `steadwellian.builds.1` untouched. Offer an explicit import for a signed-in creator on a shared browser. A legacy save does not establish who created it.
2. Accept only saved custom concepts with `order === false` and `data.custom === true`. Skip quotes, receipts, imported tab-only files and standard product builds. Never copy PO contact fields, referral data, prices or checkout state. Use the existing model cleaner plus a field allowlist.
3. Map the saved ID to a stable projectId and data.id to previewId. Copy the display name, prompt, paint and trim. Ask for missing credits. Set heartBadgeId and meshRef to null. Start at Digital until the user explicitly picks hardware. Preserve the existing Roo biped preset separately from the proposed rolling Roo-Roo.
4. Validate before writing to a new `steadwell.forms.local.v1` collection. Store editor-only settings separately by ID for exact local editing. Check readback. Repeating import MUST skip already mapped IDs. Keep originals on failure, quota exhaustion or an unknown version. Never silently discard an invalid record.
5. On logout clear active member state. Enforce owner checks before displaying bound projects. Browser storage alone provides no confidentiality on a shared machine. For public export clear heartBadgeId and personality, inspect prompt and credits, and require explicit consent. Future sync must reauthorize access server-side.

### Gallery and commerce

Gallery entries come from a reviewed catalog. Each credit names its scope, creator, license or review status, source URL if available and whether that specific contribution is original to Steadwell. Use additionalCredits for the separate character, mechanical base, firmware, mesh and thumbnail. Render badges per scope. A missing grant MUST display as pending internally. Keep pending items out of the public Gallery.

A cleared entry MUST resolve reviewRef to an actual approval record for the exact asset versions. Review allowed uses, notices, modifications and the named rights holder. Verify source links against a curated list before rendering. Only approved RP1 and RP1 Pro catalog entries can carry a purchase-ready SKU in v1. Recheck server catalog, price and eligibility on every order. A public JSON file cannot establish rights or switch on checkout.

## 6. Pilots and attribution

**Roo-Roo.** Credit Jim “Jet” Neilson and Dieter Sturm for the JET-A-ROO character. Record their review of silhouette, expression, movement, voice and comic timing before publishing the adaptation. Obtain approval for each intended use, including manufacture, redistribution of design files and character remixes. Keep the biped preview and rolling proposal clearly labelled. The [rolling example](examples/forms/roo-roll.json) intentionally has no linked mesh.

**RoboParty.** Preserve RoboParty RP1 identification and version. Link the existing configurator for a standard purchase, reservation or institutional quotation. A customized digital preview remains a creator project. Do not imply vendor sponsorship or a new partnership.

| Source | Review scope |
| --- | --- |
| [Seeed Studio XIAO Robot Kit](https://wiki.seeedstudio.com/xiao_robot_kit_getting_started/) | Credit the hardware. Record the actual grant for each printable file, schematic and firmware revision before reuse |
| [Open Duck Mini v2](https://github.com/apirrone/Open_Duck_Mini) · Antoine Pirrone and contributors | Repository lists Apache-2.0. Verify separately hosted models, policies and character artwork |
| [Microduck](https://github.com/pollen-robotics/microduck) · Pollen Robotics and contributors | Repository lists Apache-2.0. Review CAD, software and bundled dependencies individually |
| [RoboParty RP1](https://github.com/Roboparty/RP1) | Root repository lists GPL-3.0 and directs readers to sub-repository terms. Check the exact hardware, model and software sources used |

For distributed [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) material, include the license, retain applicable notices, flag modified files and carry forward applicable NOTICE content. For [GPL-covered distributions](https://github.com/Roboparty/RP1/blob/main/LICENSE), document the applicable version, modifications, license and corresponding-source delivery obligations before release. Route ambiguous or mixed grants to review. A hardware purchase confers no automatic clearance for promotional artwork. Exclude unlicensed Romi imagery, social posts and third-party renders. Review even a new render for rights in the underlying design.

Follow the [OSHWA definition](https://oshwa.org/definition/) when preparing a public hardware release. Identify the open portion precisely. Include editable native CAD, BOM, drawings, assembly instructions, applicable firmware or interface documentation and explicit licensing alongside STEP and STL. Distinguish Steadwell fabrication, modifications, sales and warranty from upstream work. Separate proprietary character assets from the independently usable base.

## 7. Release gates

| Gate | Required result |
| --- | --- |
| Project interchange | Validate fixtures and negative cases. Round-trip a real save, confirm no PO or identity leakage, repeat import without duplicates and recover after a simulated storage failure |
| Mechanical interchange | Fit two different shells on the same identified spine without modifying it. Demonstrate battery service, cable clearance, latch retention, arm travel and stable motion |
| Electrical and control | Approve a measured load budget, connector drawing and fault response. Log startup, stop, lost command, sensor fault and restart tests on a restrained rig before free movement |
| Pilot review | Record creator sign-off and rights per asset, compare each preview to its intended physical build and publish only substantiated capabilities |
| Commerce | Exercise legacy links, guest previews, sign-in return, saved projects and test checkout. Verify the same referral, fulfillment and refund paths as the existing storefront |

Record revision IDs, test conditions, acceptance limits, measured results, reviewer and date for each physical test. Set limits before testing. Missing measurements leave that combination unqualified. Breaking changes to a dock require a new interface revision. Breaking changes to the project format require a new schema version and a tested migration. Neither version automatically changes the other.
