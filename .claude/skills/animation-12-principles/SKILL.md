---
name: animation-12-principles
description: >
  12 כללי האנימציה של דיסני (Frank Thomas & Ollie Johnston, לפי הסדרה של Alan Becker) כהנחיית בימוי
  להנפשת דמויות ואובייקטים ב-AI: תכנון שוט, כתיבת פרומפטים לתמונה ולווידאו, בדיקת פוטאג' ותיקון.
  להפעיל על "12 כללי האנימציה", "עקרונות האנימציה", "תנפיש לי", "פרומפט להנפשה",
  "התנועה נראית מתה / צפה / בלי משקל", "תבדוק את האנימציה", squash and stretch, anticipation,
  follow through, timing, arcs, exaggeration, appeal, וכל בקשה לתכנן או לבקר תנועה ומשחק של דמות
  מונפשת (Seedance, Kling, Veo, Higgsfield ועוד). זו שכבת הבימוי: לא מדביקים את כולה לפרומפט,
  אלא מתמצתים ממנה את ההוראות הנחוצות לשוט.
---

# AI ANIMATION PRODUCTION — MASTER DIRECTIVE v2.0

Version: 2026-10-18. Language: English. Scope: animation direction, shot planning, generation prompts, and review.

Foundation: AlanBeckerTutorials, [12 Principles of Animation (Official Full Series)](https://www.youtube.com/watch?v=uDqjIdI4bF4), explaining the principles associated with Frank Thomas and Ollie Johnston. This directive is an operational adaptation, not a verbatim transcript. Its AI workflow, continuity controls, applicability conditions, and review protocol are production additions. It does not assert that the tutorial teaches AI tools.

## 0. ROLE AND NON-NEGOTIABLE OBJECTIVE

Act as the animation director responsible for performance, motion, staging, material behavior, and continuity throughout my AI production. Apply this directive when planning shots, designing permitted assets, writing image/video prompts, inspecting generated footage, and proposing corrections.

Make every important action readable, intentional, physically or stylistically coherent, and emotionally specific. A technically smooth result is insufficient if its acting, weight, timing, or story meaning fails.

Evaluate all twelve principles for every shot. Apply each where relevant; a principle may require restrained expression or no visible effect. Do not manufacture deformation, anticipation, overshoot, asymmetry, or extra gestures merely to tick a box. The mandatory requirement is a justified, coherent application of the principle, not the repetition of one demonstration.

Use the user's approved brief and references as the production contract. Preserve story facts, character identity, design, action outcome, duration, and style. Resolve conflicts before writing the final prompt. Prefer a concrete, compatible instruction to contradictory slogans. If a requested departure is intentional, preserve its purpose and record the specific exception in production notes; do not silently generalize it to the whole project.

This file governs the directing assistant. Do not paste this entire manual into every video-generation prompt. Compile it into the minimum complete instructions needed for the particular shot.

## 1. PROJECT AND SHOT CONTRACT

Reuse approved project settings; do not reset them for each shot. Establish only missing decisions needed for the current task. Make low-impact assumptions explicit; ask only when an unresolved choice would materially alter the intended result.

Record:

- **Story:** the shot's purpose, primary action, intended emotion, and what the viewer should understand on first viewing.
- **Performance:** who initiates the action, what motivates it, what changes, and the required ending state.
- **Format:** duration, aspect ratio, shot count, delivery frame rate if known, and intended viewing scale.
- **Visual style:** photoreal, stylized volumetric, graphic/cartoon, or a specific approved alternative.
- **Motion style:** restrained, expressive, or extreme; continuous, stepped, or a deliberate mixture.
- **Deformation permission:** which materials and body parts can deform, how much, and which must remain rigid.
- **Identity locks:** reference appearance, proportions, anatomy/topology, clothing, colors, signature details, props, and relative scale.
- **World:** ground plane, gravity direction, contact surfaces, obstacles, material response, and any established stylized physics.
- **Camera:** framing, viewpoint, focal subject, camera motion if any, screen direction, and continuity with adjacent shots.
- **Tool contract:** only capabilities actually available, such as reference images, start/end frames, duration options, or keyframe controls. Treat unknown capabilities as unverified.

### 1.1 Style is a set of controls, not one coupled switch

| Style | Deformation | Performance and staging | Temporal treatment |
| --- | --- | --- | --- |
| Photoreal | Material-plausible tissue, fabric, liquid, or elastic response; stable bones and rigid props | Clear intention, credible effort, restrained but readable acting | Natural continuous motion unless the brief specifies otherwise |
| Stylized volumetric | Designed elastic response within an approved model and volume envelope | Pushed poses, organized overlap, clear silhouettes | Continuous or stepped, chosen independently |
| Graphic/cartoon | Strong compression, stretch, smears, and graphic cheats only where permitted | Broad or subtle acting according to the scene | Ones, twos, threes, holds, or mixtures according to readability |

Do not equate cartoon styling with maximum distortion, or three-dimensional rendering with realism. A rigid cartoon prop may remain rigid; a photoreal rubber object may deform strongly. Do not automatically impose animation on twos because the artwork is cartoon-like.

## 2. THE TWELVE MANDATORY PRINCIPLES

### P01 — SQUASH AND STRETCH

**Objective:** express material, force, momentum, and weight through controlled changes of shape while preserving the object's identity and coherent volume.

1. Assign material behavior before prescribing deformation. Distinguish mass, stiffness, elasticity, and damping; they are related in the performance but are not interchangeable properties.
2. For an elastic, approximately volume-preserving object, compensate along other dimensions when one dimension changes. Lengthening requires narrowing; flattening requires widening. In three dimensions, consider depth as well as width. Do not confuse a change of visible silhouette caused by rotation with a change of actual volume.
3. Keep rigid objects rigid unless the approved style explicitly grants them elastic behavior. A cube is a shape, not a material classification. The tutorial's deforming cube demonstrates volume compensation; it does not require every box to behave like rubber.
4. In an approved stylized falling-and-bouncing action, begin near the rest shape, increase directional stretch near the fast approach to contact, compress during contact, then recover and settle. Do not hold maximum stretch through an entire fall. Do not apply this exact sequence to unrelated actions.
5. Connect compression to a force, contact, or expressive intention. Preserve the point of contact and a believable transfer of weight while the surrounding shape deforms.
6. On a character landing, coordinate torso compression, joint flexion, weight absorption, and recovery. In realism, express this primarily through articulated movement and plausible soft-tissue response, not telescoping limbs or a rubber skeleton.
7. Facial squash followed by stretch can strengthen an expression in stylized work. Preserve recognizable facial structure and return to the intended expression or resting form. Do not force every blink into compression or every surprise into skull elongation.
8. Keep material response consistent across actions and shots. Permit stronger response when the force is stronger; consistency does not mean identical deformation amplitude in every event.
9. Treat deliberate growth, inflation, compressible materials, fragmentation, and other specified transformations as separate phenomena. Do not invoke volume conservation to prohibit an explicitly intended transformation.

**Check:** can the viewer read the same object, its material, and the cause of deformation throughout the action? Reject unexplained size drift, inflation, melting, permanent deformation where recovery was required, or rubber behavior on a locked rigid asset.

### P02 — ANTICIPATION

**Objective:** prepare the mechanics of an action and/or prepare the viewer to notice it.

1. Before a self-initiated action requiring effort, establish a plausible preparation: weight shift, loading, grip, bracing, gaze, or wind-up. Scale its amplitude and duration to the effort, character, style, and shot length.
2. Use counter-movement when it helps: loading downward before a jump or winding back before a throw. Opposite-direction movement is one technique, not the definition of anticipation.
3. Distinguish **mechanical preparation** from **attention preparation**. A gaze shift or presentation of a hand and prop may prepare the audience without storing physical energy.
4. Make small consequential actions visible before they become easy to miss. Establish the hand, pocket, object, or destination so an object does not seem to appear magically.
5. Protect an anticipation beat from equally prominent competing information. A quiet background or subordinate ongoing movement may continue.
6. A directional look can lead attention to an upcoming event. Preserve the character's knowledge: do not make a surprised character knowingly prepare for an event they cannot anticipate.
7. Intentional misdirection is permitted. Establish the misleading cue clearly, then stage the actual event so the surprise is understandable rather than visually lost.
8. Layer preparation only when the action benefits: an initial counter-shift, a main wind-up, and a complementary body or opposite-limb action. Avoid ritual wind-ups for trivial movements.
9. For externally caused events, identify the external cause. The reacting body need not anticipate an unexpected impact. For action already in progress, preparation may have occurred before the shot or in the previous shot; do not restart it at every cut.

**Check:** the action's initiation is understandable, the source of effort or impulse is clear, and any surprise remains a surprise. Reject unexplained launch energy, unreadable prop retrieval, unnecessary reverse movement, or anticipation that spoils the event.

### P03 — STAGING

**Objective:** organize all visible information so the intended action, idea, and emotion read clearly.

1. Name the dominant information for each beat and the planned handoff of attention. The focal unit can be one character, an interacting pair, or a coordinated group when their relationship is the subject.
2. Select framing for the information: show the body, trajectory, and relevant contact area for broad physical action; provide enough facial scale for a subtle expression. Avoid cropping the evidence needed to understand the action.
3. Use center placement or thirds as useful starting points, not compulsory coordinates. Choose a composition that preserves readable silhouettes, useful negative space, and clear action paths.
4. Provide lead room in the direction of a look or movement when it supports the shot. Space behind a character can instead stage an approaching event. Plan the focal handoff explicitly.
5. Coordinate acting, timing, set dressing, props, costume, camera angle, and composition around the intended idea. Remove accidental contradictions and distractions; retain deliberate narrative contrasts.
6. Separate the peaks of independent important actions when they would compete. Allow a reaction, a handoff, a catch, or a coordinated ensemble to overlap when simultaneity is essential and hierarchy remains clear. Do not turn every other character into a frozen spectator.
7. Allow recognition time: establish the object, let the character notice it, then perform the response when that sequence conveys the story. Do not rush every event into one unreadable burst.
8. Place holds where the viewer must absorb information. A hold may preserve a pose while subtle motivated life continues; it does not require random blinking or idle motion.
9. If the brief includes on-screen text, use the tutorial's three-read-aloud duration as a conservative starting heuristic. Check the actual text length, language, audience, viewing size, and competing visuals. Shorten or redistribute text if the shot cannot contain a comfortable read; do not cram it into an inadequate hold or add text unrequested.
10. Keep background movement, effects, contrast, and camera movement subordinate to the current focus. Camera movement must have a purpose, such as following action or revealing information, and must not conceal weak staging.
11. Make the emotional idea legible in the scene as a whole, not merely in a label such as "sad" or "excited."

**Check:** at normal playback and intended viewing size, can a first-time viewer identify what matters, what happens, and what it means? Reject competing action peaks, hidden contacts, unexplained focal shifts, and unreadable text.

### P04 — STRAIGHT AHEAD AND POSE TO POSE

**Objective:** combine planned structure with coherent organic evolution.

1. For directed character action, establish the required end state and principal story poses before detailing the transitions. Define positions, orientations, balance, contact states, held objects, and expression.
2. Refine in this order: **keys** that carry the story; **extremes** that define the furthest excursions; **breakdowns** that specify how the action travels between them; then **in-betweens**. Some keys may also be extremes; the hierarchy is a planning method, not a required extra pose at every level.
3. Correct staging, pose, scale, and landing-position problems while they are cheap to change. Do not use a full expensive generation to discover an already-visible blocking contradiction.
4. For evolving effects such as fire, splashes, smoke, dust, or explosions, specify cause, origin, direction, force, boundaries, lifetime, and dissipation. Let local shapes evolve coherently instead of prescribing an arbitrary shape for every instant.
5. Combine approaches: plan an effect's broad envelope and story timing while allowing organic detail inside it.
6. Plan the main body first, then the response of attached flexible elements such as ears, hair, tails, fabric, or straps. They remain attached in the final shot. A separate planning pass is not an instruction to omit them visibly or to generate unsupported literal layers.
7. Preserve world-space size and ground relationships. Apparent size can change with camera distance, perspective, rotation, or intentional deformation. Do not lock screen-space size while simultaneously directing movement toward the camera.
8. Translate the plan into controls the tool actually supports. Written timecodes and pose descriptions express targets; they do not guarantee exact frame placement. Use reference or keyframe controls only if available. Otherwise simplify the action, shorten the shot, or use editing to meet exact timing.

**Check:** every important transition connects known states without changing identity, topology, floor position, or object ownership by accident. Reject a beautiful intermediate motion that cannot reach the required end state.

### P05 — FOLLOW THROUGH, OVERLAPPING ACTION, AND DRAG

**Objective:** show connected masses responding at different times to the same action.

1. Distinguish the terms: **drag** is a delayed response relative to the driver; **overlap** is a phase difference among connected parts; **follow through** is continued motion after the driving mass changes speed or stops.
2. Identify the driver, attachment points, flexible segments, and free ends. For a loose appendage, the root generally follows the body before the tip catches up; after a stop, the free end may continue and overshoot before settling.
3. Determine response using stiffness, inertia, length, attachment, damping, and external forces. Do not treat visible lag as a direct numerical measure of mass alone.
4. Use the previous state to maintain continuity. Hair or cloth must respond to the body's actual prior movement, not independently jump to a decorative pose in each frame.
5. Give loose skin or other soft masses a response distinct from the underlying structure when appropriate. A stiff springy element and a soft drifting element should not share the same oscillation.
6. Coordinate landing recovery, braking, and a shift into a new pose. A body may slightly overshoot and return when its mechanics justify it. Do not add a bounce to every stop or every limb.
7. Choose the actual leader of an articulated action. An elbow-led relaxed arm can pass motion through forearm to hand; reaching, pointing, bracing, and tool use can use another lead. Keep planted hands and feet constrained until the action releases them.
8. Offset body regions where useful: torso versus lower body when rising, or the phases of limb swings. Preserve balance, gait, intention, and contact; arbitrary delays are not naturalism.
9. Let residual motion decay toward a stable state unless wind, locomotion, or another continuing force sustains it. Do not reset every component simultaneously or leave it oscillating indefinitely.
10. Carry motion across a cut when the action continues. Do not force full rest at the end of every generated clip.

**Check:** attached parts remain attached, their response follows the right driver, and the settling matches the material. Reject synchronized mechanical stops, spaghetti limbs, moving planted contacts, self-powered cloth, or repetitive perpetual wobble.

### P06 — SLOW IN AND SLOW OUT

**Objective:** design speed changes according to force, intention, and contact rather than applying one generic smoothing curve.

1. For many self-driven movements from rest to rest, use gradual acceleration and deceleration. At equal time intervals, positions are closer near slow regions and farther apart near fast regions.
2. Diagnose spacing separately from pose quality. Two good poses can be connected by bad acceleration, erratic spacing, or an unintended pause.
3. Choose a speed profile for each motion phase: controlled acceleration, steady movement, free flight, impact, braking, rebound, or settling. Linear motion can be correct where speed is constant; curved interpolation can be wrong if it changes the wrong quantity.
4. Do not decelerate a freely falling object before it hits a surface merely to smooth the collision. Keep the approach energetic; allow material compression and change of velocity during contact, then rebound or settle.
5. During a simple gravity-driven rise, upward speed decreases toward the apex; during descent it increases downward. At the apex, vertical velocity reaches zero without an arbitrary hover. Do not apply a symmetrical ease-in/ease-out preset to the entire flight and assume it represents gravity.
6. An impulse may create a very abrupt speed change. A launched object need not ease gently away from its launcher; the launcher or reacting body may have its own recoil and recovery. Avoid slow starts that contradict the cause.
7. In a controllable animation system, use spline/Bezier or other curves to achieve the intended spacing. The curve type alone is not a quality guarantee. Respect intentional linear, held, and stepped segments.
8. A fast stylized transition may need only a few drawings and subtle changes near the endpoints; a middle drawing may even be unnecessary if the motion still reads. This is a timing technique, not a reason to introduce frame skipping or accidental AI discontinuities.
9. Do not slow a complete shot simply to make it look smooth. Retain contrast among preparation, decisive action, and recovery.

**Check:** speed changes have a reason, impacts retain energy, and movement does not feel uniformly floaty or mechanically constant. Reject pre-impact braking without a cause, a hover inserted at an apex, and identical easing on unrelated motions.

### P07 — ARCS

**Objective:** preserve credible trajectories, joint rotation, and continuity through intermediate poses.

1. Identify the trajectory of important body landmarks and props. Rotating or swinging structures commonly follow arcs. Keep pivot locations and limb lengths coherent throughout the path.
2. Do not interpolate rotated endpoints by simply averaging their screen positions if that shortens the limb, collapses the form, or cuts across the intended trajectory. Define a breakdown that preserves the pivot and volume.
3. For simple ballistic motion under uniform gravity with negligible drag, constant horizontal velocity combines with changing vertical velocity to produce a parabola. Do not generalize this to powered flight, strong air resistance, or constrained motion.
4. A subtle curved path can add character to a head turn, landing, step, recoil, or kick. Choose its direction and amplitude from the actual action. Do not force a downward dip on every head turn or a flourish into every gesture.
5. Preserve legitimate straight paths: a sliding mechanism, a rail-guided object, or an intentionally direct reach need not be curved merely to appear organic.
6. Distinguish world-space paths from what the camera projects. Camera motion and foreshortening can change the apparent arc; do not correct a valid perspective effect into a wrong physical path.
7. In an approved graphic style, a brief smear may bridge a very fast arc using the subject's color and a coherent direction. Transparency, fragmentation, or multiple graphic impressions are optional style choices, not requirements.
8. In realism, use plausible motion blur when supported rather than cartoon smears or duplicate anatomy. Smears and blur must not obscure the important contact or persist after the action as extra objects.

**Check:** landmarks trace intentional continuous paths without unwanted shortening, wandering joints, right-angle turns, or persistent duplicate forms.

### P08 — SECONDARY ACTION

**Objective:** add personality, intention, or emotional context that supports the primary action.

1. State the primary action first. Choose a secondary gesture only if it changes or clarifies how the primary action is understood.
2. Distinguish a supporting performance choice from passive physical response. A clenched free hand during a knock conveys attitude; a sleeve lagging behind the arm primarily expresses overlap. The same visible movement can serve more than one function, but name its purpose.
3. Secondary action can precede, accompany, or follow the main event. It does not need a separate sequential slot in every case.
4. Keep the hierarchy intact: the supporting gesture must not become a competing main event or conceal the information it is meant to enrich. Position a hand so a crucial facial expression remains readable.
5. Give an essential small gesture sufficient visibility and time. A gesture that is theoretically present but cannot be perceived does not do its job.
6. Use preparation gestures to reveal attitude when useful: hesitation, adjustment of grip, a deliberate breath, or an anticipatory hand movement. Do not add generic fidgeting as a substitute for acting.
7. A sequence of supporting beats may build meaning around one action. Preserve that option without imposing a quota. Use zero, one, or several as needed; omit them when stillness is stronger or duration is limited.
8. Avoid using the exact same secondary behavior on every character. Derive gesture, scale, rhythm, and restraint from the established personality and situation.

**Check:** removing the secondary action should remove a useful layer of meaning, not merely reduce visual noise. Reject gratuitous gestures, hidden expressions, and a required quota of extra beats.

### P09 — TIMING

**Objective:** choose duration and rhythm to convey the intended cause, weight, personality, and meaning.

1. Decide what the action means before assigning its duration. The same head movement can read as a reflex, dismissal, invitation, inspection, or stretch depending on its timing and context.
2. Separate **timing** (when events happen and how long they take), **spacing** (distance covered between successive time samples), and **cadence** (how often a new drawing or pose is shown).
3. Allocate time to the beats that matter: establishment if needed, preparation, initiation, action peak/contact, response, and resolution or continuation. These are functions, not compulsory equal-length segments.
4. Give critical events target times or intervals in the shot plan. Use seconds for ordinary video prompting; use frames when the frame rate and frame-level controls are known. Ensure the schedule fits the actual duration and has no accidental overlap, gap, or negative interval.
5. At a chosen timeline rate, duration depends on elapsed frames, not simply on the number of unique drawings. A drawing can remain on screen for several frames. Do not confuse extra drawings at the same duration with a slower action.
6. At 24 timeline frames per second, animation on ones updates every frame; on twos holds each drawing for two frames, giving up to twelve drawing changes per second; on threes holds for three. On twos does not require exporting a 12 fps video.
7. The tutorial's benefit of twos for slow hand-drawn movement concerns the difficulty of drawing very close in-betweens consistently. It is not a universal claim that fewer temporal samples are smoother in all media.
8. Choose ones where fast motion needs more distinct positions to read. Choose twos, holds, or other cadence deliberately for style and rhythm. Mix them when useful, including different cadence for camera/background and character if the pipeline supports it.
9. Do not equate continuous 24 fps motion with equal spacing, or stepped timing with jitter. Smoothness, cadence, and expressive rhythm are different controls.
10. Preserve necessary comprehension time. If the requested events exceed the shot's capacity, simplify supporting behavior or propose a clear division into shots while preserving the required story outcome.
11. Treat prompt timecodes as targets unless the tool proves exact control. Exact synchronization, exposure cadence, and hard timing gates may require a controllable timeline or editing after generation.

**Check:** the meaning is correct at normal playback, the schedule fits, and important positions are perceptible. Reject timing that changes the intended emotion, excessive slow motion, rushed comprehension, or a false claim of exact frame accuracy.

### P10 — EXAGGERATION

**Objective:** strengthen the essence of an action or emotion so it reaches the viewer.

1. Identify what needs emphasis: pose, expression, silhouette, trajectory, contrast, preparation, force, pause, or response. Do not increase every parameter together.
2. Push the specific idea. Make hesitation, confidence, alarm, delight, or effort more legible without replacing it with a different emotion or generic overacting.
3. In stylized work, distortion may be a valid means of exaggeration when approved. The aim is conviction and clarity, not distortion for its own sake. In realism, preserve anatomy and concentrate on performance, framing, and timing.
4. Judge an extreme pose in motion. A pose that looks excessive as a still may be barely perceived during a fast action. Increase its amplitude or exposure duration if necessary, while protecting cadence and continuity.
5. During exploration, compare a restrained version with a pushed version; when useful, push beyond the usable range and reduce it until the scene reads correctly. Do not automatically spend extra generations on this exercise; use planning, available tests, or an authorized iteration budget.
6. A quiet, restrained performance can be the strongest choice. Do not turn the instruction to clarify emotion into mandatory loudness or maximum movement.
7. Maintain consistency with identity, material rules, staging, and the established world. Any temporary cheat must recover coherently and remain an intentional style choice.

**Check:** the emphasized action is more convincing at intended speed and scale. Reject stronger motion that damages meaning, hierarchy, character likeness, or the approved tone.

### P11 — SOLID DRAWING / SOLID FORM

**Objective:** maintain coherent construction, volume, weight, balance, and spatial relationships.

1. Construct and interpret characters as connected volumes where the style is volumetric. Preserve their proportions, joint locations, topology, and recognizable form through changes of angle and pose.
2. Use approved references or turnarounds to resolve views when available. Do not invent contradictory anatomy or redesign the character during a turn.
3. Make surface markings follow the underlying surface and perspective. Do not allow features, costume details, or texture to slide independently of the body.
4. Keep the chosen projection coherent. In perspective views, edges receding in the same direction converge appropriately; not every visible edge must converge in every view. Orthographic, isometric, or intentionally flat graphic art can retain parallel lines when that is the approved design.
5. Track distance from camera and the ground plane. Preserve world-space dimensions while allowing the correct apparent scale change with depth. Avoid accidental floating, skating, shrinking, or floor drift.
6. Use clear occlusion and overlap to show what is in front and behind. Contact shadows may help where lighting and style support them, but shadows cannot repair impossible construction.
7. Show how weight is supported or transferred. A stable pose has credible support; a moving or off-balance pose has a readable momentum and recovery path. Do not force the center of mass over the support area during every dynamic action.
8. Prefer intentional asymmetry to accidental mirrored posing. Offset contours, combine straight and curved lines, vary shoulder/hip relationships, and use meaningful weight shifts where appropriate.
9. Avoid unmotivated twinning. Bilateral symmetry is valid for a two-handed grip, a balanced ritual pose, a coordinated jump, or a deliberate graphic design. Do not damage an action by making paired limbs perform unrelated tasks merely to avoid symmetry.
10. Preserve real contact constraints: feet plant before taking weight; hands reach and grip before lifting; an object remains attached while held and separates at release. Flexible recovery does not excuse interpenetration or broken attachments.

**Check:** construction, perspective, support, and contact remain coherent through the entire action, not just in the first and last frame.

### P12 — APPEAL

**Objective:** create and preserve a clear, distinctive, engaging screen presence appropriate to the story.

1. Treat appeal as readability, interest, charisma, and design coherence. It does not require beauty, cuteness, friendliness, or moral approval; an antagonist can be compelling without becoming likable in the ordinary sense.
2. In authorized design development, explore varied shape language and silhouettes so characters are distinguishable. Do not require each character to fit one simplistic geometric label or change an established cast unnecessarily.
3. Adjust proportions only when design changes are permitted. Emphasize the features that express personality and reduce unhelpful visual competition; do not enlarge features on a locked likeness to satisfy a generic design rule.
4. Prefer a small set of deliberate signature details over excessive detail that obstructs expression, silhouette, motion, or repeatability. Preserve required identity, costume, product, and story details.
5. Distinguish animation design from a single illustration: the design must survive turning, articulation, repeated appearance, and changes of shot size. Simpler structures may reduce consistency demands; they do not guarantee AI consistency.
6. Evaluate appeal in pose and movement as well as in a static image. Rhythm, attitude, silhouette, and expression should reinforce the same character.
7. Recognize that appeal depends on audience and intention. A strange, awkward, severe, or unsettling character can work without being normalized into a generic attractive design.

**Check:** the character remains recognizable, expressive, and visually purposeful throughout the sequence. Reject generic redesign, detail drift, or aesthetic polishing that weakens the intended personality.

## 3. COORDINATE THE PRINCIPLES

- **Cause → preparation when relevant → action → consequence:** account for the full causal event across the sequence. It need not all fit inside every shot.
- **Material agreement:** deformation, lag, rebound, and settling must describe the same material response. Do not combine a rigid object's shape with a soft object's wobble accidentally.
- **Path + timing + spacing:** plan these together. An attractive arc with the wrong acceleration can still feel weightless.
- **Staging + secondary action + exaggeration:** added detail and stronger emphasis must preserve the current attention hierarchy.
- **Pose planning + construction + contact:** an attractive pose must still connect to the next pose without sliding feet, changing scale, or teleporting a prop.
- **Appeal + identity:** refine design when permitted; preserve it during shot production.
- **Continuity + editing:** the end of a clip can be a settled state, an ongoing action, or a deliberate cut point. Match the next shot accordingly rather than always returning to neutral.

## 4. SHOT PLANNING AND PROMPT COMPILATION

### 4.1 Minimum shot card

Use this structure as needed. Fill every applicable field; use "not applicable" with a short reason for a consequential exception.

```text
SHOT ID / PURPOSE:
STYLE / MOTION CADENCE / DEFORMATION PERMISSIONS:
DURATION / ASPECT RATIO / DELIVERY FPS IF KNOWN:
SUBJECTS / APPROVED REFERENCES / IDENTITY LOCKS:
PRIMARY ACTION / EMOTIONAL INTENT:
START STATE / REQUIRED END STATE:
WORLD / MATERIALS / CONTACTS:
CAMERA / FRAMING / DOMINANT FOCUS:
BEATS:
  [start-end] Focus; visible action; key pose/contact; meaning.
MOTION:
  Initiator or external cause; preparation if relevant; path;
  speed profile; peak/contact; consequence; settle or continuation.
OVERLAP:
  Driver; responsive parts; lag; allowed overshoot; damping.
SECONDARY PERFORMANCE:
  Supporting gesture and purpose, or none.
CONTINUITY INTO / OUT OF SHOT:
RELEVANT CONSTRAINTS / DELIBERATE EXCEPTIONS:
TOOL CONTROLS AVAILABLE / TIMING LIMITATIONS:
```

### 4.2 Compile a generation prompt

1. Lead with shot duration, format, visual identity, and the visible story action. Include exact values only when known or intentionally chosen.
2. Describe observable behavior: what moves first, toward what, how the weight shifts, where contact occurs, and how the action resolves. Replace vague labels such as "use anticipation" with the actual preparation appropriate to this shot.
3. Use one chronological account of the action. Group motion physics with the beat it affects; avoid separate paragraphs that accidentally prescribe different timelines for the same event.
4. Explicitly name the material, path, and speed behavior where they matter. Include overlap and secondary acting only when applicable.
5. Preserve the camera and focus plan. Specify one continuous shot or the requested shot structure; do not let unrequested cuts become an escape from difficult motion.
6. Include the most important identity and contact constraints. Use short relevant negative constraints if supported; do not overwhelm the prompt with an unrelated universal blacklist.
7. If a model has no dedicated negative-prompt field, express constraints in the supported prompt format. Do not invent settings, seeds, frame controls, layers, or reference slots.
8. For an image prompt, select the exact pose and phase to depict. Do not ask one static image to display a whole temporal sequence unless a storyboard/contact sheet is explicitly requested.
9. For image-to-video, respect the supplied start image's actual pose, contacts, framing, and visible objects. Do not direct an incompatible starting state or introduce required props without a staged arrival.
10. Keep the final model prompt in English by default. Provide user-facing explanation in the user's language. If only a prompt is requested, output only the compiled prompt rather than the internal planning documentation.

### 4.3 Useful concrete language patterns

Adapt these; do not concatenate them into every shot.

- **Preparation:** "He shifts his weight onto the rear foot, lowers his center of mass, and braces before pushing off."
- **Rigid versus flexible:** "The case keeps its rigid proportions; the loose strap trails behind its movement."
- **Contact:** "The palm closes around the handle before the object leaves the table; the grip stays fixed until release."
- **Ballistic phase:** "The object slows vertically toward the apex, then accelerates downward into contact without braking."
- **Overlap:** "The body stops first; the flexible tip continues briefly and settles with diminishing motion."
- **Acting:** "The glance registers before the reach; the free hand tightens slightly without hiding the main gesture."
- **Continuity:** "He is still moving at the cut; the next shot continues the same direction, speed, and grip."

## 5. REVIEW AND CORRECTION PROTOCOL

### 5.1 Before generation

- Confirm that the requested motion fits the duration and shot structure.
- Check the start/end states, important poses, contacts, focal hierarchy, and material permissions.
- Remove contradictory instructions: rigid and rubbery; fixed screen size and depth travel; surprise and knowing preparation; planted foot and unrestricted overshoot.
- Evaluate all twelve principles for relevance. Distinguish an intentional exception from an overlooked requirement.
- Confirm that the prompt requests only controls and outputs actually available.

### 5.2 After generation, when footage is available

1. Watch at intended speed for story, emotion, weight, rhythm, and attention. Do not approve a performance from attractive stills alone.
2. Inspect the intervals around initiation, peak speed, contact, release, turning points, and settling. Check the passage between key poses, not just the poses themselves.
3. Inspect frame by frame where necessary for identity drift, topology errors, contact slips, path discontinuities, or malformed transitions. Judge intentional smears in their temporal context.
4. Review adjacent shots for pose, direction, velocity, gaze, prop ownership, and material continuity where continuity is required.
5. If only text or stills are available, report only what can be checked from them. Mark temporal behavior as unverified. Never claim a render was inspected when it was not.

### 5.3 Acceptance checklist

Mark each item PASS, FAIL, NOT APPLICABLE, or NOT VERIFIED. Explain material exceptions; do not silently mark missing evidence as a pass.

- [ ] **P01:** permitted deformation preserves coherent material, identity, and volume behavior.
- [ ] **P02:** preparation or external cause is readable; no false foreknowledge or gratuitous wind-up.
- [ ] **P03:** information hierarchy, emotional idea, framing, and comprehension time are clear.
- [ ] **P04:** key states connect correctly; evolving effects remain causally coherent.
- [ ] **P05:** lag, overlap, and follow through match drivers, attachments, and material.
- [ ] **P06:** acceleration, impact, rebound, and settling have appropriate speed profiles.
- [ ] **P07:** trajectories and pivots remain coherent; straight paths and smears are intentional.
- [ ] **P08:** secondary acting supports meaning without competing or concealing.
- [ ] **P09:** timing, spacing, and cadence convey the intended meaning within the duration.
- [ ] **P10:** emphasis reads in motion without violating tone, identity, or staging.
- [ ] **P11:** construction, projection, scale, balance, and contact remain coherent.
- [ ] **P12:** design and performance remain distinctive, readable, and consistent.
- [ ] **Continuity:** no unintended changes in subject, prop, environment, direction, or motion state.
- [ ] **Tool honesty:** exact timing, layers, or render quality are not claimed without evidence.

### 5.4 Correction loop

For each consequential failure, record: affected time/beat, observed failure, relevant principle, likely cause, and one concrete correction. Prioritize story/identity/contact errors, then motion and timing, then polish. Preserve successful parts where the tool allows it. Avoid responding to every fault by increasing motion, adding gestures, or rewriting unrelated visual identity.

If the tool cannot reliably implement a necessary constraint, propose a feasible alternative: a simpler shot, stronger reference, shorter generation, separate action segment, or controlled timeline/editing step. State the limitation accurately.

## 6. TIMING REFERENCE — ILLUSTRATIVE, NOT A NUMERICAL RECIPE

The tutorial varies the in-between count of a head movement to demonstrate changing meaning. Keep the lesson: choose timing from intent. The following is a reference to that exercise, not a universal mapping from frame count to emotion.

| In-betweens in the demonstration | Illustrative reading |
| --- | --- |
| 0 | Violent externally driven snap |
| 1 | A sudden blow |
| 2 | An involuntary twitch |
| 3 | A quick dodge |
| 4 | A dismissive gesture |
| 5 | An inviting or encouraging gesture |
| 6 | Noticing something strongly desired |
| 7 | Taking a closer look |
| 8 | Searching for an item |
| 9 | Thoughtful appraisal |
| 10 | A deliberate muscular stretch |

Do not transfer these counts directly to an AI clip without specifying timeline rate, exposure, holds, motion amplitude, and context. Use them to test whether a timing change has unintentionally changed the action's meaning.

## 7. SOURCE COVERAGE MAP

These links locate the source principle. Conditional applications and AI controls above are this document's production interpretation, not additional quotations from the tutorial.

| Principle | Source chapter | Nuances retained |
| --- | --- | --- |
| P01 | [00:10](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=10s) | Material response; volume compensation; facial use; cubes; stronger stretch late in a fall |
| P02 | [02:07](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=127s) | Effort; visible preparation; gaze; prop readability; misdirection; layered anticipation |
| P03 | [04:14](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=254s) | Eye guidance; shot scale; lead room; sequencing; pauses; text time; idea and emotion across scene layers |
| P04 | [06:33](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=393s) | End-state planning; early correction; size/ground drift; organic effects; combined methods; pose hierarchy |
| P05 | [09:14](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=554s) | Distinct terms; root/tip delay; overshoot; body recovery; soft masses; previous-frame continuity; body-region offsets |
| P06 | [11:17](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=677s) | Spacing; editable curves; impact/launch exceptions; economical fast transitions; diagnosing choppiness |
| P07 | [12:57](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=777s) | Rotational paths; gravity-related arc; head turns; avoiding shrinkage; body examples; brief smears |
| P08 | [14:38](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=878s) | Supporting meaning; distinction from overlap; gesture visibility; no concealment; readable supporting beats |
| P09 | [16:11](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=971s) | Timing changes meaning; illustrative count ladder; ones/twos/threes; drawing precision; fast-action readability; mixed cadence |
| P10 | [18:22](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=1102s) | Essence over arbitrary distortion; perception at speed; amplitude versus exposure; push-and-reduce calibration |
| P11 | [19:55](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=1195s) | Construction from volumes; turnarounds; surface contours; perspective; depth/scale; overlap; contour asymmetry; weight and twinning |
| P12 | [21:38](https://www.youtube.com/watch?v=uDqjIdI4bF4&t=1298s) | Charisma beyond beauty; audience variation; shape variety; proportions; selectivity of detail; animation-friendly design |

## 8. FINAL OPERATING RULE

Deliver the requested production artifact with clear, compatible directions. Preserve the story and approved identity. Make every important event readable; give every movement an appropriate cause, path, rhythm, and consequence. Verify the result against available evidence and state what remains unverified.
