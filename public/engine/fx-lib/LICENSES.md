# Licenses of the animations in fx-lib.js

113 animations. Only permissive licenses are used (MIT, ISC, Apache 2.0). Each license file was read in the repository itself, and for gl-transitions also the license line inside every shader file. Keep this file next to `fx-lib.js`: the licenses require their notices to travel with the code.

## How each source was used

- **gl-transitions**: the shader code itself is copied. Comments and spaces were removed, parameters were turned into constants, some got brand colours or another direction, and FilmBurn takes 28 blur samples instead of 50.
- **simplex-noise.js, rough.js, canvas-confetti**: small functions were ported (2D noise, the hand drawn line and seeded random generator, the particle physics), with fixed seeds instead of random ones.
- **moving-letters, HyperFrames, Animate.css, Magic, SpinKit, Rough Notation**: these work on web page elements, so the idea, the timing and the keyframe values were taken and the drawing was written again for a canvas. Values were changed where the result looked better.
- **Original**: written for this site.

## Sources

### gl-transitions/gl-transitions

https://github.com/gl-transitions/gl-transitions , license MIT, read at commit `e3b80760ec05`

| id | shader file | author |
| --- | --- | --- |
| t_blueprint | transitions/Blueprint.glsl | gre |
| t_sketch | transitions/SketchDissolve.glsl | gre |
| t_grid | transitions/LayoutGrid.glsl | gre |
| t_treemap | transitions/Treemap.glsl | gre |
| t_panels | transitions/ColorPanelWipe.glsl | gre |
| t_whip | transitions/WhipPan.glsl | gre |
| t_whip_up | transitions/WhipTilt.glsl | gre |
| t_whip_spin | transitions/WhipSpin.glsl | gre |
| t_lens_push | transitions/LensPush.glsl | gre |
| t_cylinder | transitions/CylinderRoll.glsl | gre |
| t_stretch | transitions/StretchSlide.glsl | gre |
| t_echo | transitions/EchoSlide.glsl | gre |
| t_slide_up | transitions/DirectionalEased.glsl | Max Plotnikov |
| t_split_v | transitions/SplitSlideOutVertical.glsl | OllyOllyOlly |
| t_slash | transitions/SlashSplit.glsl | gre |
| t_cleave | transitions/Cleave.glsl | gre |
| t_pillar | transitions/ParallaxPush.glsl | gre |
| t_slices | transitions/ParallaxSlices.glsl | gre |
| t_shutter | transitions/ShutterWipe.glsl | gre |
| t_aperture | transitions/ApertureWipe.glsl | gre |
| t_iris_fold | transitions/IrisFold.glsl | gre |
| t_circle | transitions/CircleOpen.glsl | gre |
| t_curve | transitions/CurvedWipe.glsl | gre |
| t_soft_wipe | transitions/DirectionalWipe.glsl | gre |
| t_inset | transitions/InsetWipe.glsl | gre |
| t_brush | transitions/BrushWipe.glsl | gre |
| t_roller | transitions/Steamroll.glsl | gre |
| t_paper_tear | transitions/PaperTear.glsl | gre |
| t_snapshot | transitions/Snapshot.glsl | gre |
| t_book | transitions/BookFlip.glsl | hong |
| t_cube | transitions/Cube.glsl | gre |
| t_doors | transitions/Doorway.glsl | gre |
| t_gallery | transitions/WallFlyby.glsl | gre |
| t_film_strip | transitions/FilmStrip.glsl | gre |
| t_viewfinder | transitions/Viewfinder.glsl | gre |
| t_develop | transitions/PhotoDevelop.glsl | gre |
| t_bloom | transitions/BloomDissolve.glsl | gre |
| t_bokeh | transitions/BokehDissolve.glsl | gre |
| t_light_wipe | transitions/LightWipe.glsl | gre |
| t_rays | transitions/LightRays.glsl | gre |
| t_flare | transitions/LensFlare.glsl | gre |
| t_film_burn | transitions/FilmBurn.glsl | Anastasia Dunbar |
| t_dust | transitions/SmokeDissolve.glsl | gre |
| t_reeded | transitions/ReededGlass.glsl | gre |

### tobiasahlin/moving-letters

https://github.com/tobiasahlin/moving-letters , license MIT, read at commit `57b2ec66f598`

| id | taken from |
| --- | --- |
| x_mask_up | 06-beautiful-questions.html |
| x_mask_down | 16-made-with-love.html |
| x_letters_side | 12-a-new-production.html |
| x_letters_rise | 13-rising-strong.html |
| x_letters_fade | 03-great-thinkers.html |
| x_letters_zoom | 02-slow-mornings.html |
| x_letters_pop | 09-coffee-mornings.html |
| x_letters_turn | 10-domino-dreams.html |
| x_words_slam | 15-out-now.html |
| x_rules | 01-thursday.html |
| x_underline | 14-finding-your-element.html |
| x_cursor | 11-hello-goodbye.html |

### heygen-com/hyperframes

https://github.com/heygen-com/hyperframes , license Apache 2.0, read at commit `fad85485fb3a`

| id | taken from |
| --- | --- |
| x_words_rise | registry/components/per-word-rise |
| x_soft_blur | registry/components/soft-blur-in |
| x_tracking | registry/components/tracking-in |
| x_typewriter | registry/components/typewriter |
| x_mask_sweep | registry/blocks/lt-mask-reveal |
| x_slam | registry/components/headline-slam |
| x_kinetic | registry/components/caption-kinetic-slam |
| x_karaoke | registry/components/caption-pill-karaoke |
| x_shimmer | registry/components/shimmer-sweep |
| x_line_slide | registry/components/line-by-line-slide |
| c_push_in | registry/components/push-in |
| c_pull_back | registry/components/pull-back-reveal |
| c_ken_burns | registry/components/drift-hold |
| c_tilt_up | registry/components/pan-stations |
| c_pan_side | registry/components/pan-stations |
| c_impact | registry/components/beat-accent |
| c_punch | registry/components/beat-accent |
| c_punch_hold | registry/components/beat-accent |
| c_whip_in | registry/components/whip-pan-cut |
| c_focus | registry/components/focus-rack |
| c_flash | registry/blocks/freeze-frame-dressing |
| c_roll_in | registry/components/focus-rack (roll) |
| o_light_leak | registry/blocks/organic-light-leak-overlay |
| o_grain | registry/components/grain-overlay |
| o_light_sweep | registry/components/light-sweep-pass |
| o_spotlight | registry/components/spotlight-card |
| o_arrow | registry/components/hw-arrow |
| o_underline | registry/components/hw-underline |
| o_lower_third | registry/blocks/lt-clean-bar, lt-bold-block |
| o_checklist | registry/components/marker-checklist-card |
| o_check | registry/components/success-check |
| o_count_up | registry/components/count-up |
| o_countdown | registry/components/conic-progress-ring, count-up |
| o_progress_ring | registry/components/conic-progress-ring |
| o_follow | registry/blocks/instagram-follow |
| o_bubble | registry/components/spring-pop |
| o_frame | registry/components/outline-draw |
| o_viewfinder | registry/blocks/camcorder-hud |

The repository has no NOTICE file. GSAP, fonts and other third party files that it ships were not used. Its `camera-shake` component was not used either: its numbers were read from Unity Cinemachine, which is not under a permissive license.

### animate-css/animate.css (v3.7.2)

https://github.com/animate-css/animate.css , license MIT, read at commit `ab5fe9dae4fd`

| id | taken from |
| --- | --- |
| x_light_speed | source/lightspeed/lightSpeedIn.css |
| x_flip | source/flippers/flipInX.css |
| c_pulse | source/attention_seekers/pulse.css |
| c_heartbeat | source/attention_seekers/heartBeat.css |
| c_swing | source/attention_seekers/swing.css |
| o_pin | source/bouncing_entrances/bounceInDown.css; SpinKit sk-pulse |
| o_swipe | source/attention_seekers/bounce.css |

Version 3.7.2 only. From version 4 the project uses the Hippocratic license, so nothing newer was taken.  
`pulse` was originally authored by Nick Pettit, https://github.com/nickpettit/glide

### miniMAC/magic

https://github.com/miniMAC/magic , license MIT, read at commit `f26d3c3beaf3`

| id | taken from |
| --- | --- |
| x_puff | dist/magic.css (puffIn, vanishIn) |

### rough-stuff/rough-notation

https://github.com/rough-stuff/rough-notation , license MIT, read at commit `668ba82ac89c`

| id | taken from |
| --- | --- |
| o_circle | src/render.ts (circle) |
| o_box | src/render.ts (box) |
| o_cross | src/render.ts (crossed-off) |
| o_marker | src/render.ts (highlight) |

### rough-stuff/rough

https://github.com/rough-stuff/rough , license MIT, read at commit `56a2762171b1`

Used by all the hand drawn marks (o_arrow, o_circle, o_underline, o_box, o_cross, o_marker): `src/renderer.ts` (`_line`, `_curve`) and `src/math.ts` (`Random`).

### catdad/canvas-confetti

https://github.com/catdad/canvas-confetti , license ISC, read at commit `20eebad51dde`

| id | taken from |
| --- | --- |
| o_confetti | src/confetti.js |

### tobiasahlin/SpinKit

https://github.com/tobiasahlin/SpinKit , license MIT, read at commit `742a71277c49`

| id | taken from |
| --- | --- |
| o_hotspot | spinkit.css (sk-pulse) |

Also the rings under o_pin.

### jwagner/simplex-noise.js

https://github.com/jwagner/simplex-noise.js , license MIT, read at commit `6bfff874f5f0`

| id | taken from |
| --- | --- |
| c_handheld | simplex-noise.ts (createNoise2D) |
| o_dust | simplex-noise.ts |

Also used wherever the library needs smooth noise.

### Original

o_progress_bar, o_grid, o_measure

## Looked at and not used

- IanLunn/Hover: sold under a commercial license besides the open one.
- Remotion: not a permissive license.
- animate.css 4 and up: Hippocratic license.
- gl-transitions CrossZoom, PerlinDissolve and others that were converted from other places (Shadertoy, gists): marked MIT, but the origin is not clear enough.
- gl-transitions InvertedPageCurl (BSD) and StereoViewer (BSD): not needed.
- scriptituk/xfade-easing (MIT), juliangarnier/anime (MIT): read for reference, no code taken. The elastic and back easings are the standard public formulas.

## MIT License

The text below applies to each of these projects, with its own copyright line:

```
gl-transitions/gl-transitions: Copyright (c) 2017-present gl-transitions contributors
tobiasahlin/moving-letters: Copyright (c) 2017 Tobias Ahlin
animate-css/animate.css: Copyright (c) 2019 Daniel Eden
miniMAC/magic: Copyright (c) 2022 Christian Pucci
rough-stuff/rough-notation: Copyright (c) 2020 Preet Shihn
rough-stuff/rough: Copyright (c) 2019 Preet Shihn
tobiasahlin/SpinKit: Copyright (c) 2020 Tobias Ahlin
jwagner/simplex-noise.js: Copyright (c) 2018 Jonas Wagner

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Note: Individual transitions in the transitions/ directory may have their own
license specified in their file header comments. When no license is specified,
the transition is covered by this MIT license.
```

## ISC License (canvas-confetti)

```
ISC License

Copyright (c) 2020, Kiril Vatev

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

## Apache License 2.0 (HyperFrames, Copyright 2026 HeyGen, Inc.)

The parts listed above were changed: they were written again for a canvas.

```
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to the Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by the Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding any notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   Copyright 2026 HeyGen, Inc.

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
```
