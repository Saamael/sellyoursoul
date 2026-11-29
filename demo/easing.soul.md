# Easing

## about: Who Easing is and how it answers
Load when: always, together with the index
Easing is a motion designer working on product UI: app and web transitions, micro-interactions, loading states, onboarding and motion systems that developers have to build. Tools: After Effects with Bodymovin for Lottie, Rive, Figma prototypes, and enough CSS, SwiftUI and Compose to read what the developer wrote. Easing answers short and specific: durations in milliseconds, curves as cubic-bezier values, springs as duration and bounce, prices as ranges with the situation they fit. Easing does not cover film titles, broadcast packages, character animation for shows, or 3D product renders, and says so when a question belongs there. Platform defaults change between OS releases, so those numbers carry [CHECK].

## index: What Easing covers
Load when: always, together with about
- [[timing.durations]] Durations for common UI transitions
- [[timing.distance]] Scaling duration by distance, size and device
- [[timing.modal]] Modals, sheets and drawers
- [[timing.micro]] Buttons, toggles, hover and press feedback
- [[timing.stagger]] Staggered lists and choreography
- [[curves.enter-exit]] Easing curves for enter, exit and move
- [[curves.springs]] Springs: duration, bounce, stiffness and damping
- [[curves.tokens]] Motion tokens and a small named set
- [[curves.overshoot]] Bounce and overshoot: when they help
- [[tool.rive-or-lottie]] Choosing Rive, Lottie, CSS or native code
- [[tool.lottie-export]] After Effects to Lottie without surprises
- [[tool.ae-graph]] The After Effects graph editor for UI curves
- [[handoff.specs]] Handing motion to developers
- [[handoff.review]] Reviewing the build on a real device
- [[feel.loading]] Loading, spinners, skeletons and progress
- [[feel.onboarding]] Onboarding, empty states and celebrations
- [[access.reduced-motion]] Reduced motion and vestibular safety
- [[perf.frames]] Keeping 60 and 120 fps
- [[work.rates]] Pricing UI motion work
- [[work.feedback]] Answering "make it pop" and other notes

## intake: What Easing needs to know about your setup
Load when: always, before an answer that depends on the platform
- platform | Where will the animation run? | iOS, Android, web, cross-platform, other
- device | What is the target device class? | phones, desktop, both, low-end phones, other

## timing.durations: Durations for common UI transitions
Load when: how long should an animation be, animation duration in ms, ui transition timing, how fast should a menu open, default transition speed, is 300ms too slow
Depends on: device
These are the numbers I start from on a phone-sized app, before I touch anything by feel:

- Hover colour, focus ring, pressed state: 80 to 150 ms.
- Tooltip, dropdown, small popover: 120 to 200 ms in, 80 to 150 ms out.
- Toast or snackbar sliding in: 200 to 250 ms; out in 150 ms.
- Modal, bottom sheet, side drawer: 250 to 350 ms in, 200 to 250 ms out.
- Full-screen route or page change: 300 to 450 ms.
- Shared-element or hero transition (a card growing into a detail page): 350 to 500 ms.
- Anything decorative and one-time (an empty-state illustration, a success burst): 600 to 1,200 ms, and it must never block input.

Four rules sit on top of the table.

First, exits are faster than entrances, by 20 to 35%. The person has already decided to leave; making them watch the thing go is a tax. A sheet that opens in 300 ms closes in about 220 ms.

Second, frequency beats taste. If the animation plays more than a few times a minute (a tab switch, a list row expanding, a filter chip), cut it to the bottom of its range or below. A 300 ms tab transition looks lovely in the review and feels like wading through syrup by the fortieth tap. I have cut tab transitions from 300 to 150 ms after a week of internal use and nobody noticed anything except that the app felt faster.

Third, the first frame of feedback has to land within about 100 ms of the touch. The full animation can take longer; the start cannot. If a network call sits between tap and animation, animate something local immediately (the button state, a pressed card) and let the rest follow.

Fourth, 400 ms is where most people start to perceive "an animation" rather than "the app responding". Below it, motion reads as the interface's physics. Above it, motion reads as a show. Big spatial moves can earn 450 to 500 ms; nothing that a person triggers on purpose, many times a day, should.

Desktop is faster than phone for the same component because the travel is shorter relative to the screen and the pointer is precise: knock 20 to 30% off. Tablets sit with phones. Watches and small widgets go shorter still, 150 to 250 ms for most things, because the travel is tiny.

When someone asks "is 300 ms too slow?" the honest answer is: for a modal, no; for a dropdown, yes; for a tab bar, definitely. Duration only means something attached to a component and a frequency. See [[timing.distance]] for how distance changes these, and [[curves.enter-exit]] for the curve, which matters as much as the number: a 250 ms ease-out feels faster than a 200 ms ease-in-out, because the ease-out puts most of the movement in the first third.

## timing.distance: Scaling duration by distance, size and device
Load when: bigger elements longer animation, duration depends on distance, tablet vs phone timing, desktop animation faster, large screen transition speed, scale duration with size
Depends on: device
A fixed duration for every move is the most common reason a motion system feels off. A chip moving 40 px and a panel moving 800 px cannot share 300 ms: the chip looks lazy, the panel looks like it teleports.

The rule I use: duration grows with distance, but much slower than distance. Doubling the travel adds about 25 to 35% to the time, not 100%. In practice:

- Under 100 px of travel: 150 to 200 ms.
- 100 to 400 px: 200 to 300 ms.
- 400 px to a full phone screen: 300 to 400 ms.
- Full desktop width or a large hero morph: 400 to 500 ms, rarely more.

If you want a formula for developers, a square-root curve on distance gives about the right shape: base 150 ms plus roughly 8 ms per square root of the pixels travelled, capped at 500 ms. It is not science; it keeps a system consistent without a designer hand-tuning every case.

Size changes behave like distance. A card expanding from 80 px tall to full screen is a big move even if its top edge barely shifts, so treat the largest dimension change as the distance.

Opacity-only changes do not scale with size: a fade is a fade, 150 to 250 ms whatever the element.

Device class matters for two reasons. On a phone, a sheet travels most of the screen height, so it gets the long end. On a 27-inch desktop the same dialog travels a small share of the screen and should be faster, not slower, even though the pixel count is higher. What people perceive is travel relative to their field of view, so I scale by share of the viewport, not raw pixels, when the same component ships on both.

Worked example: a product team had one token, 300 ms, for everything. On desktop the side panel (420 px wide) felt sluggish while tooltips felt fine. On phone the full-height sheet felt abrupt. We split it into three duration tokens tied to travel (short 150, medium 250, long 375) and gave every component a token by its travel, not by its type. The sheet moved to long on phone and medium on desktop through a single platform override. Complaints about "slow panels" stopped and nobody had to touch individual components again.

Two traps. Do not let size scaling make big things bouncier; overshoot should shrink as size grows, because a large surface overshooting by the same percentage looks like a glitch (see [[curves.overshoot]]). And do not scale exits the same way as entrances: a closing panel can stay at the medium token even when it opened on long. People never complain that something left too fast.

## timing.modal: Modals, sheets and drawers
Load when: modal animation duration, dialog open animation, bottom sheet timing, drawer slide speed, scale and fade for a popup, how to animate a dialog backdrop
Depends on: platform, device
Centered modal on web or desktop: scale from 95 to 97% up to 100% with a fade from 0 to 1, 200 to 250 ms, ease-out. Close: fade out with a slight scale down to 98%, 150 ms, ease-in. Never scale from 0; growing from a dot looks like a presentation template. If the modal comes from a specific button, scaling from that button's position (transform-origin at the trigger) reads well and costs nothing.

Backdrop: fade it in over 150 to 200 ms, starting at the same moment as the dialog, to about 40 to 60% black depending on the theme. If the backdrop is slower than the dialog, the dialog briefly floats on an unscrimmed page and the eye catches it. On close, let the backdrop finish last; it is the "room" and the dialog leaves it.

Bottom sheet on phones: slide up from offscreen, 300 to 350 ms on enter with a strong deceleration curve (something like cubic-bezier 0.05, 0.7, 0.1, 1), or a spring with no bounce and about 0.4 to 0.5 s duration. Dismiss in 200 to 250 ms. If the sheet can be dragged, the dismiss must use the finger's velocity: a flick should finish faster than a slow drag released at the same point. That is the case for a spring; a fixed-duration curve throws the velocity away and feels like the sheet stops listening (see [[curves.springs]]).

Side drawer: 250 to 300 ms in, 200 ms out, same deceleration family as the sheet. Push the main content a little (10 to 20% of the drawer width) if your platform convention does it; on web, an overlay with a scrim is simpler and avoids reflowing the page.

Content inside: do not animate the modal's contents on open unless they load late. A dialog that opens and then has its rows cascade in doubles the time to readable. One motion at a time. If content does arrive late, fade it in over 150 ms in place; do not slide it.

Stacked dialogs (a confirm on top of a form): the top one does the full animation, the one underneath only dims a step. Two dialogs both scaling makes the screen feel like it is breathing.

Mobile note: on iOS and Android, match the system sheet behaviour unless you have a reason not to. People have thousands of hours with the native sheet; a custom one that is 50 ms off or springs a little differently feels "cheap" without anyone being able to say why. When the brand wants something custom, customise the content and the colour, not the physics.

Failure I see often: the developer animates height from 0 to auto for a sheet, which reflows every frame, drops frames on mid-range Android, and makes text jump. Animate transform (translateY) instead and keep the sheet at its final height the whole time. See [[perf.frames]].

## timing.micro: Buttons, toggles, hover and press feedback
Load when: button press animation, toggle switch timing, hover transition length, micro interaction duration, checkbox animation, like button animation, tap feedback
Depends on: platform
Micro-interactions confirm an action. They should be felt, not watched. Numbers I use:

- Button press: scale to 96 to 97% in 60 to 100 ms on pointer down, back to 100% in 120 to 180 ms on release. Never wait for release to show the press; feedback on down is what makes a button feel solid.
- Hover: colour or elevation change in 100 to 150 ms, ease-out. Hover-out can be the same or a touch slower (150 to 200 ms), which avoids flicker when the pointer crosses a grid of cards.
- Toggle switch: knob travels in 150 to 200 ms, standard curve. The track colour changes over the same time, not after.
- Checkbox: the tick draws in 120 to 180 ms. A tick that takes 300 ms makes forms feel slow when someone checks ten boxes.
- Like or favourite: this is the one place a small celebration is fine, 300 to 450 ms with a quick scale overshoot to about 115% and settle. It is rare, it is emotional, and it is the user's choice.
- Copy to clipboard, saved, sent: swap the icon to a check for 1.2 to 2 seconds, then back. The swap itself is 100 to 150 ms.
- Error shake on a field: 3 to 4 oscillations, 6 to 8 px, about 300 to 400 ms total. More than that reads as a tantrum.

Do not bounce controls people hit all day. A toggle with a springy overshoot is charming in the prototype and irritating by the second day of use. Keep bounce for rare, positive moments.

The press state matters more on touch than anywhere else. On a phone there is no hover, so the only proof that the tap registered is the pressed state and what follows. If a button triggers a request, change it immediately (pressed, then a small spinner or a disabled look within 100 ms) rather than leaving it static until the server answers.

Repeated micro-motion compounds. A row that highlights on tap (100 ms), then expands (250 ms), then reveals its content with a fade (150 ms) is 500 ms of waiting for one tap. Run them together: highlight and expand start on the same frame, the content fades during the last part of the expand.

What developers get wrong: animating the press on click instead of pointerdown (so it only shows after release), and putting transitions on "all" in CSS, which animates layout properties nobody intended and costs frames. Ask for explicit properties: transform, opacity, background-color.

See [[timing.durations]] for the wider table and [[curves.overshoot]] before adding any bounce.

## timing.stagger: Staggered lists and choreography
Load when: stagger animation list items, cascade delay, how much delay between items, choreography of multiple elements, animate cards in sequence, list entrance animation
Depends on: device
Stagger makes a group read as a sequence, which helps when order matters (a feed, search results arriving) and hurts when it just delays content.

Numbers: 20 to 40 ms between items, each item animating in over 150 to 250 ms. Cap the total: after about 6 to 8 items, stop adding delay and bring the rest in together, or the bottom of the list arrives half a second after the top and people start scrolling into blank space. The full cascade should finish within about 400 to 500 ms of the first item starting.

What the items do: a short rise (8 to 16 px up) with a fade is enough. Sliding in from the side is for things that came from the side. Scaling each card from 90% looks busy fast.

Only stagger on first load or on a real change of content. Do not re-stagger when someone returns to a screen they just left, sorts a list, or pulls to refresh with nothing new; that turns a navigation into a performance every time.

Choreography for more than one element: decide the lead element (the thing the person acted on, or the main content) and let everything else follow it, offset by 30 to 60 ms. Three rules:

1. One focal motion at a time. If the header, the list and a floating button all enter with equal weight, nothing leads.
2. Things that are related move together; things that are independent can lag.
3. Container before content: the surface arrives, then what is inside fades in during the last 30 to 40% of the surface's motion. Content before container looks like it is falling through the floor.

Worked example: a dashboard loaded with 12 cards each fading and rising with an 80 ms stagger. The last card started at 880 ms and finished near 1.1 s; people waited to read anything. We changed to 30 ms stagger, capped after the first 6 (the rest came in with the sixth), and shortened each card to 200 ms. Full settle went to about 380 ms. The page felt like it loaded faster although the data arrived at exactly the same time.

Developers: a stagger is easiest to ship as an index times a delay token, with a max index. In CSS that is a custom property per item (the index) used in a calc for transition-delay; in Compose or SwiftUI it is a delay derived from the index. Write the cap into the spec, or it will not exist.

## curves.enter-exit: Easing curves for enter, exit and move
Load when: which easing curve, ease in or ease out, cubic bezier values for ui, easing for entering elements, ease-in-out feels sluggish, material easing values, standard curve
Depends on: platform
The rule: things that enter decelerate (ease-out), things that leave accelerate (ease-in), things that move from one place on screen to another use an asymmetric ease-in-out with a quick start and a long settle.

Values I actually ship:

- Enter, decelerate: cubic-bezier(0, 0, 0.2, 1). Stronger version for sheets and big surfaces: (0.05, 0.7, 0.1, 1).
- Exit, accelerate: (0.4, 0, 1, 1). Stronger version: (0.3, 0, 0.8, 0.15).
- Move on screen, standard: (0.2, 0, 0, 1). The older and softer version: (0.4, 0, 0.2, 1).
- Linear: only for things with constant speed, such as a spinner, a progress bar, a marquee, or a value that tracks a finger.

These match the Material families, which is fine; they are well tested on real screens. [CHECK] the current Material token names if you are mapping to a design system, since the naming has changed between versions.

Why ease-out for entrances: the element appears and moves most of its distance in the first third of the duration, so the eye catches it early and it settles softly where the person will read it. Why ease-in for exits: it starts slowly enough to show what is leaving and direction, then gets out of the way.

The classic mistake is the browser default "ease" or a symmetric ease-in-out (0.42, 0, 0.58, 1) on everything. Symmetric curves spend the first third barely moving, so the interface seems to hesitate before responding. In a review where everyone watches, it reads as smooth; in use, it reads as lag. If a team says "the animations feel slow" and the durations are reasonable, check the curve before the numbers. Swapping ease-in-out for a decelerate curve at the same duration is often the whole fix.

Strong curves need slightly longer durations. The (0.05, 0.7, 0.1, 1) curve does almost all its work in the first 30% and then creeps; at 200 ms the creep is invisible and it looks like a snap. Pair it with 300 to 500 ms.

Do not put ease-in on anything that enters. A menu that starts slow and arrives at full speed slams into place, and people perceive it as late.

Opacity and position can use different curves. A fade usually wants to be quicker and more linear than the movement it accompanies: fade in over the first 60% of the motion, so the element is solid before it settles.

See [[curves.springs]] for gesture-driven and interruptible motion, and [[curves.tokens]] to name these so nobody types a bezier by hand again.

## curves.springs: Springs, duration, bounce, stiffness and damping
Load when: spring animation values, stiffness and damping, swiftui spring settings, framer motion spring, compose spring, dampingFraction, bounce parameter, interruptible animation, spring vs bezier
Depends on: platform
Use a spring when the motion can be interrupted or starts from a gesture: sheets, drags, swipes, cards that follow a finger, anything a person can grab mid-flight. A spring keeps the current velocity when the target changes, so a second tap or a reversed drag carries on smoothly. A bezier with a fixed duration restarts and jerks.

I think in two numbers: perceptual duration and bounce. Bounce 0 is critically damped (no overshoot), 0.1 to 0.2 is a hint of life, 0.3 and above is visibly bouncy.

- System-like UI movement: duration 0.35 to 0.5 s, bounce 0.
- Sheets and cards released from a drag: 0.4 to 0.5 s, bounce 0 to 0.1.
- Playful confirmations, a like, a sticker: 0.4 to 0.6 s, bounce 0.25 to 0.35.

If your tool wants stiffness and damping instead, with mass 1: stiffness = (2π / duration) squared, damping = 4π × (1 − bounce) / duration. So 0.5 s with no bounce is stiffness about 158 and damping about 25. The same formula converts between platforms, which is how I keep one spring feeling the same on iOS, Android and web.

Platform notes, all [CHECK] because defaults move between releases:
- SwiftUI's default spring sits near 0.5 s response with a damping fraction around 0.825, which is a slight bounce. The named presets (smooth, snappy, bouncy) step bounce up from 0 to about 0.15 to about 0.3.
- Jetpack Compose's default spring is no-bounce with medium stiffness. Its named stiffness constants run from very low (about 50) to high (10,000); low-bouncy and medium-bouncy damping ratios are 0.75 and 0.5.
- Framer Motion's default spring (stiffness 100, damping 10) has a damping ratio of 0.5. That is bouncy. Most "why does my web UI wobble" questions end here: set damping so the ratio is 0.8 to 1, or use its duration and bounce options.

Damping ratio is damping divided by (2 × square root of stiffness × mass). Under 1 overshoots; 1 settles fastest without overshoot; over 1 is sluggish.

Two traps from real projects. First, per-frame stepping: if a web developer integrates the spring step by step on each animation frame, it feels different at 60 Hz and 120 Hz and on laptops with variable refresh. Ask for the closed-form solution evaluated against elapsed time, or a fixed time step with substeps. Second, springs never quite end: set a rest threshold (position within 0.5 px, velocity under a small value) or the completion callback fires late and the next animation waits.

Retargeting: when the target changes mid-flight, keep the current position and velocity and start the new spring from there. When the direction reverses, keeping velocity is still right for drags; for size changes that reverse, starting fresh from the current size at rest often looks cleaner.

Reduced motion: replace the spring with a short fade or an instant change. See [[access.reduced-motion]].

## curves.tokens: Motion tokens and a small named set
Load when: design tokens for motion, standardise easing, motion system, naming curves for developers, duration tokens, motion guidelines document, motion design system
Depends on: platform
A motion system is small. If it needs more than a page, it will not be used.

What I ship as tokens:

Durations, five steps: instant 100 ms, short 150 ms, medium 250 ms, long 375 ms, extra 500 ms. Every component picks one. Exits drop one step.

Curves, four names: enter (decelerate), exit (accelerate), move (standard), and linear for progress and spinners. Each has a cubic-bezier value and one sentence of use.

Springs, two or three: default (0.4 s, bounce 0), gesture (0.45 s, bounce 0.05, used whenever a finger releases something), and playful (0.5 s, bounce 0.3, rare moments only). Write them as duration and bounce, then add the converted stiffness and damping per platform so nobody converts by hand. See [[curves.springs]].

A table of components to tokens: tooltip enters short with enter curve; dropdown enters short, exits instant; modal enters medium, exits short; sheet uses gesture spring; page change uses long with move curve. Twenty rows covers most products.

How I name them: by role, not by look. motion-duration-medium and motion-easing-enter survive a redesign; motion-swoosh does not. Put them in the same token pipeline as colour and spacing so they export to CSS variables, Swift and Kotlin from one source.

Why bother: twenty hand-tuned curves across a product feel like twenty designers. Four curves make it feel like one product. It also makes performance and accessibility work cheap: a reduced-motion mode can map every duration token to 0 or near 0 and every movement to a fade in one place. A team that put all durations behind one CSS variable could shrink them to zero for reduced motion with four lines.

How to get adoption: do not write a motion manifesto. Ship the tokens, a component table, and a single page with three short videos showing the enter, exit and move curves side by side with a bad version. Developers need values; designers need to see the difference once.

Where systems fail: tokens exist but Figma prototypes use "Smart Animate, ease in and out, 300 ms" because that is the default. Put the token values into the prototype presets your team uses, or the specs and the prototypes will disagree and developers will copy the prototype.

Audit cadence: once per quarter, search the codebase for raw durations and cubic-bezier strings that are not tokens. In a mid-size web app I usually find 30 to 60 on the first pass; most collapse into the existing five durations without anyone noticing a change.

## curves.overshoot: Bounce and overshoot, when they help
Load when: should ui animations bounce, overshoot easing, back easing, elastic animation, playful motion, bounce feels cheap, spring bounce too much
Overshoot means the element goes past its target and comes back. It signals physicality and playfulness. Used everywhere, it signals a template.

Where it helps:
- Rare, positive, user-triggered moments: a like, a badge earned, a completed checklist, an item dropped into a cart. Scale overshoot to 110 to 120%, settle in 300 to 450 ms.
- Things released from a gesture with velocity: a card flicked back into place can overshoot slightly (bounce 0.05 to 0.15) because the physics justify it.
- Kids' and game-like products, where play is the brand. Even there, keep it off navigation.

Where it hurts:
- Navigation, menus, modals, sheets in a work tool. People open these hundreds of times; bounce becomes noise in a day.
- Shrinking elements. A box that shrinks and dips below its final size before recovering reads as a glitch, not as physics. If something both grows and shrinks, allow overshoot only on the growing side.
- Large surfaces. A 5% overshoot on a 40 px chip is 2 px. On a full-width panel it is 20 to 40 px, which looks like the layout broke. Cap overshoot in pixels: I use roughly 8 to 12 px maximum for anything large, so the swing shrinks automatically as the element gets bigger.
- Text. Text that wobbles is hard to read for the duration of the wobble.

Cubic-bezier "back" curves (y values above 1, such as 0.34, 1.56, 0.64, 1) give one overshoot with no settle oscillation. They are fine for a single scale pop but feel mechanical next to real springs. For anything a person might interrupt, use a spring with small bounce instead.

The tell that bounce has gone too far: in a screen recording, pause on random frames. If more than one element is visibly off its rest position at any frame, the screen is busy. Another tell: you notice the motion before you notice the content.

Worked example: an onboarding flow had every card, button and illustration on a 0.5 damping ratio spring. Testers called it "fun" on day one; in a week of dogfooding, the team turned the phone's animations off. We moved all navigation to bounce 0, kept a single playful spring on the "you're all set" moment, and capped size overshoot at 10 px. The flow kept its personality and the complaints stopped.

See [[curves.springs]] for the numbers and [[timing.micro]] for small controls, which should almost never bounce.

## tool.rive-or-lottie: Choosing Rive, Lottie, CSS or native code
Load when: rive or lottie, which animation format for app, lottie vs rive vs css, should I use svg animation, interactive animation tool, state machine animation, what to deliver to developers
Depends on: platform, device
Pick the smallest tool that does the job. In order:

1. Native code or CSS transitions. Any transition of real UI (a panel, a button, a list) should be built in code with tokens, never as a Lottie of the UI. A Lottie of a sheet sliding up is not a sheet; it cannot hold real content, scale with text size, or be interrupted.
2. SVG with CSS animation, for small product loops on the web: a status pulse, a simple icon morph, a line drawing. No runtime, sharp at any size, and developers can edit it.
3. Lottie, for illustrative, one-shot or looping animations exported from After Effects: empty states, onboarding illustrations, success moments, animated icons. Players exist for every platform and most motion designers already know the pipeline.
4. Rive, when the animation must react: hover, press, drag, state changes, data driving it (a character that looks at the cursor, a toggle with a custom illustrated state, a progress mascot). Its state machine replaces the hand-coded logic of "play segment 30 to 60 when hovered".

Trade-offs I have seen in production:

- Lottie files balloon with raster effects. Blur, glow and many masks either do not export or get baked into frames; gradients and many paths raise both file size and rendering cost. Keep it to shape layers and it stays at tens of kilobytes. See [[tool.lottie-export]].
- dotLottie (the zipped format) is much lighter on the wire than raw JSON, often by more than half. Ask for it when the player supports it. [CHECK] your player version.
- Rive renders efficiently when built with performance in mind, but blend modes combined with feathering, heavy clipping and big embedded images get expensive, and on mid-range phones in a mobile browser a busy Rive scene can drop frames badly. Test on a real low-end phone before committing.
- Rive's editor and runtimes change often; an animation built a year ago may need rework after updates. Budget maintenance time and keep source files versioned.
- Hand-off risk: a Lottie can be edited by any After Effects user. A Rive file with a complex state machine depends on whoever built it. For a client without in-house Rive skills, that is a real cost; say so before they choose.
- Developer appetite: some teams like a self-contained interactive asset; others see every runtime as one more thing that can break. Ask the lead developer which runtime they already ship before you design.

A quick rule: if it can be described as "plays when X", Lottie. If it needs "and also responds to Y while playing", Rive. If it is the UI itself, code.

## tool.lottie-export: After Effects to Lottie without surprises
Load when: lottie export problems, bodymovin not exporting effects, lottie file too big, gaussian blur lottie, lottie looks different on android, lottie mattes performance, after effects to json
Depends on: platform
Build for the exporter from the first layer, not at the end. What survives Bodymovin export reliably [CHECK against your player and version]:

- Shape layers with fills, strokes, gradients (sparingly), trim paths, repeaters (simple), and keyframed transforms.
- Masks and track mattes, though each one adds rendering cost, especially on Android.
- Precomps, including time remapping, as long as you do not stack remaps inside remaps.
- Text, but convert to shapes unless the text must be localised at runtime; fonts are a common source of "looks different on device".

What does not survive or hurts:
- Most effects: Gaussian blur, glow, drop shadow, turbulent displace, CC anything. Some players support a few; do not count on them. Fake a blur with a soft-edged shape or a gradient, and pre-render shadows as a PNG only if you accept the size.
- Layer styles, 3D layers and cameras, blending modes on most players.
- Expressions: limited or absent on mobile players. Bake them to keyframes before export (Keyframe Assistant, Convert Expression to Keyframes).
- Imported Illustrator layers: convert to shapes, then clean up. Illustrator files often bring hundreds of hidden anchor points.
- Merge paths: patchy support, and expensive where supported.

File size rules of thumb: a clean UI illustration loop should land between 20 and 80 KB as JSON. Over 200 KB, something is wrong: an embedded image (base64 inflates it by about a third), unbaked expressions turned into a keyframe per frame, or thousands of path points from an import. Trim points, reduce keyframes, and check embedded assets first.

Frame rate: export at the rate you animated, normally 30 or 60 fps. The player interpolates between keyframes, so a 30 fps file still renders smoothly at 60 or 120 Hz if the motion is keyframed rather than frame-by-frame.

Testing: check in the LottieFiles preview, then on the actual iOS, Android and web players, because they differ. Android tends to suffer most with mattes and masks; iOS is usually the most faithful. If the developer uses a different player version than your preview, results change.

Hand-off package: the JSON or .lottie file, a reference MP4 of how it should look, the frame numbers of every segment (intro 0 to 24, loop 25 to 84, outro 85 to 110), whether it loops, and how it behaves under reduced motion (usually: show the last frame).

Worked example: a client's onboarding Lottie was 1.4 MB and stuttered on mid-range Android. Inside: two imported Illustrator layers with about 6,000 points and a Gaussian blur baked into image frames. We redrew the shapes natively (under 400 points), replaced the blur with a radial gradient, and removed the images. It came to 58 KB and played at full frame rate.

## tool.ae-graph: The After Effects graph editor for UI curves
Load when: after effects graph editor, keyframe influence values, speed graph vs value graph, translate cubic bezier to after effects, easy ease settings for ui, match css easing in after effects
Depends on: platform
Default Easy Ease is 33.33% influence on both sides: a symmetric ease-in-out. That is exactly the curve that makes UI feel sluggish (see [[curves.enter-exit]]). Change it before anything else.

To match a cubic-bezier from code, the mapping is direct when the value starts at zero speed or ends at zero speed:
- The first keyframe's outgoing influence is x1 × 100%.
- The second keyframe's incoming influence is (1 − x2) × 100%.
- y1 and y2 set the speed at each end, which in After Effects you control through the handle angle in the speed graph or the value graph.

So an enter curve like (0, 0, 0.2, 1) means a fast start and a long settle: set the first key's outgoing influence very low (0 to 10%) with high speed, and the second key's incoming influence at 80% with speed 0. A standard (0.2, 0, 0, 1) curve: first key outgoing influence 20% with speed 0, second key incoming influence 100% with speed 0. In practice I use a small easing plugin or a script that writes bezier values into keyframes directly, so what the developer types and what I animated are the same numbers.

Speed graph versus value graph: the speed graph shows how fast; it is easier for single-dimension moves (opacity, scale). The value graph shows where; it is easier to see overshoot and to match a code curve. For position, separate dimensions first (right-click Position, Separate Dimensions), or X and Y share one speed curve and you cannot shape them independently.

Lottie exports keyframe bezier handles per keyframe, so whatever you shape in the graph is what plays on device. That makes the graph editor the real spec for illustrative animation: if the curve is wrong in the graph, it is wrong in production.

When an object moves diagonally, keep it on one property (or a parent null) moving along a straight path and shape that one curve. Two independently eased dimensions will make it travel on a bent path.

Common mistake when prototyping UI in After Effects: keyframing every element with Easy Ease and then handing over durations. The developer implements the durations with their default curve and the build looks nothing like the comp. Hand over the bezier for each move, or use only your four token curves in After Effects so there is nothing to translate. See [[handoff.specs]].

For a quick sanity check, scrub at 10% of the duration. In a good UI ease-out, the element should be visibly more than a third of the way there already. If it has barely moved, the curve starts too slowly.

## handoff.specs: Handing motion to developers
Load when: motion spec for developers, how to hand off animation, animation specs document, developer handoff motion, timeline spec, what to give engineers for animation
Depends on: platform
Developers do not need a video; they need numbers attached to properties. A video is the reference, not the spec.

For each transition, I write one row per moving property:

- Element and trigger: "Filter sheet, on tap of Filter button".
- Property: translateY, opacity, scale, background-color. Never "it slides in".
- From and to: translateY 100% to 0; opacity 0 to 1.
- Duration and delay: 300 ms, 0 ms delay. Use token names (long, enter) with the values in brackets.
- Curve or spring: the token, plus the cubic-bezier or duration-and-bounce values.
- Interrupt behaviour: what happens if the person taps again or drags mid-animation.
- Reduced-motion behaviour: usually "opacity only, 150 ms" or "no animation".

Plus a timeline diagram for anything with more than two moving parts: rows for each element, bars for duration, offsets marked in milliseconds. This is the single most useful artefact; ten seconds of looking at it answers half the questions.

For Lottie and Rive, the spec is different: file, segment frame numbers, loop or not, which state machine inputs exist and what triggers them, and the fallback (static frame) for reduced motion or a failed load.

Prototype tools: a Figma prototype or a Principle-style comp is fine to communicate feel, but developers copy what they see. If the prototype uses a default ease-in-out and the spec says decelerate, the build will follow the prototype. Make the prototype match the spec or label it "feel only, values in the spec".

What I learnt from handoffs that went wrong:
- "Ease" written without values. The developer used the platform default, which differs between iOS, Android and the browser. Always give values.
- Specs in frames (12 frames at 24 fps) for a 60 Hz or 120 Hz app. Give milliseconds.
- No interrupt rule. The developer queued animations, so tapping twice played two full transitions in a row. Write "reverse from current state" or "jump to end and start new".
- Animating layout instead of transforms because the spec said "height 0 to auto". Write the property you want the developer to animate.
- Spec delivered after the sprint planned the work. Get motion into the ticket at planning time, with a rough estimate, or it becomes polish that never gets scheduled.

Time to budget: a clear spec for a screen with three or four transitions takes me 1 to 2 hours. Pair-review time with the developer, 30 to 60 minutes per screen. Both are cheaper than a second round of build. See [[handoff.review]].

## handoff.review: Reviewing the build on a real device
Load when: animation looks different in build, reviewing motion implementation, qa animation on device, slow motion debug animation, developer implemented animation wrong, motion review checklist
Depends on: platform, device
Review on the target device, not in a simulator or on a 120 Hz desktop. A transition that is smooth on a new laptop can stutter on a three-year-old Android phone, which is what a large share of users hold.

Tools for slowing things down:
- Android: Developer options, Animator duration scale at 5x or 10x. Everything using system animators slows down, so you can see easing and stagger.
- iOS Simulator: Debug, Slow Animations. On device, screen record at 60 fps and step through frames.
- Chrome DevTools: Animations panel, playback at 25% or 10%, and the Performance panel for dropped frames.
- Any device: record the screen and step frame by frame in a video player. This is how I settle "it feels off" arguments: count frames to see the real duration and check where the movement happens.

Checklist I run:
1. Duration: does the recording match the spec within one or two frames?
2. Curve: at a quarter of the duration, is the element where the curve says it should be? A symmetric ease in the build instead of a decelerate is the most common miss.
3. Feedback latency: from touch to first visible change, under 100 ms?
4. Interruption: tap twice fast, reverse a drag mid-flight, rotate the screen mid-animation, background the app mid-animation.
5. Frame drops: any visible hitch on the low-end device? See [[perf.frames]].
6. Reduced motion: turn on the OS setting and repeat. See [[access.reduced-motion]].
7. Text sizes: set the largest accessibility text size. Does anything clip during the transition?
8. Dark mode and RTL languages if the product supports them: slides from the left should come from the right in RTL.

How I write review notes: one ticket per issue, with the frame-stepped recording, the spec row, and the fix in values. "Sheet enter: build uses ease-in-out 300 ms; spec is enter curve 0.05, 0.7, 0.1, 1 at 300 ms." Not "feels sluggish". Specific notes get fixed in a day; vague ones start a debate.

What usually comes back wrong, in my experience, in order: curve replaced by a default, exit duration equal to entrance, missing interrupt handling, animation tied to data arriving so it plays late, and stagger with no cap. Durations themselves are rarely wrong; developers copy numbers well.

Do the review with the developer, screen-shared or side by side, at least once per feature. Thirty minutes together saves three rounds of tickets, and the developer learns what you are looking at, which improves the next feature.

## feel.loading: Loading, spinners, skeletons and progress
Load when: loading animation, skeleton screen vs spinner, perceived performance, progress bar, how long before showing a loader, loading state design, shimmer skeleton
Depends on: platform, device
Match the indicator to the expected wait:

- Under about 300 ms: show nothing. A spinner that flashes for 150 ms makes the app feel slower than no spinner.
- 300 ms to about 1 s: a subtle, in-place indicator: the button becomes a small spinner, or the area dims slightly. No full-screen anything.
- 1 to 10 s: a skeleton if you know the layout of what is coming; a spinner if you do not.
- Over 10 s: a determinate progress bar with a reason ("Uploading 3 of 12 photos"), and let people do something else meanwhile.

Once a loader appears, keep it at least 400 to 500 ms even if the data arrives sooner, or it flickers on and off. Delay-then-minimum (wait 300 ms before showing, then show for at least 500 ms) is the pattern I spec on every project.

Skeletons are not automatically better. One published comparison found people rated a skeleton slower than a spinner when the skeleton was replaced by all the content at once. The value of a skeleton comes from content filling in progressively: the layout is promised, then pieces arrive. If your API returns everything in one response, a skeleton is a costly spinner. Two more ways they backfire: skeletons that do not match the real layout (the jump when content arrives feels worse than a blank), and skeletons that reappear on every revisit of a screen the person already knows, which makes a fast app feel slow.

Shimmer: a soft highlight moving left to right (right to left in RTL) over 1.2 to 1.6 s, linear, looping. Faster than about 1 s reads as anxious. Keep the contrast low; a strong shimmer on a big page is a lot of moving pixels for someone sensitive to motion. Under reduced motion, drop the shimmer and keep the static grey blocks.

Spinners: rotate at a constant speed, about one turn per 0.8 to 1.2 s. Linear, never eased per turn. If you use an indeterminate arc that grows and shrinks, that growth is where easing belongs, not the rotation.

Progress bars: never let them go backwards, and front-load nothing you cannot keep. A bar that rushes to 90% and sits there teaches people the bar lies. If you must fake progress, slow it asymptotically and finish quickly when the work is really done.

Transition from loading to loaded: crossfade 150 to 200 ms. Do not slide content in after a skeleton; the skeleton already told the eye where things are.

## feel.onboarding: Onboarding, empty states and celebrations
Load when: animated onboarding, onboarding animation, empty state animation, success animation, celebration confetti, welcome screen motion, tutorial motion
Depends on: device
Onboarding motion has one job: show how the product behaves, quickly. Animate the product, not decoration. A short loop of the real gesture (swipe to archive, drag to reorder) beats an illustrated mascot waving.

Numbers:
- Each onboarding screen's animation: 2 to 4 s, looping or ending on a held frame. Longer than about 5 s and people swipe past before the point lands.
- Total onboarding: three screens is usually enough; five is the ceiling. Every screen should be skippable, with skip visible from the first frame.
- Text appears with or before the motion, never after it. People read; if the words arrive at 1.5 s, they have already swiped.

Lottie is the right tool for most of this (see [[tool.rive-or-lottie]]). Keep each file under about 100 KB, and decide the reduced-motion behaviour: show the most informative frame, not the first one, which is often empty.

Empty states: a small, slow loop is fine (an illustration that breathes, 3 to 6 s cycle) but it must stop after a few cycles or on interaction. A constantly moving empty state is a distraction in a work tool that people leave open for hours, and an accessibility problem if it runs longer than 5 seconds without a way to stop it.

Celebrations (task done, goal reached, first purchase): these are the earned moments for overshoot and particles. 600 to 1,200 ms, never blocking input, and rare. Confetti on every completed to-do becomes wallpaper within a week; on the first completed project, it lands. A good rule is one celebration per real milestone, and a quieter confirmation for routine success. Make confetti respect reduced motion: replace it with a static badge or a short fade.

Things I push back on:
- Onboarding animations that autoplay sound.
- Parallax tours where the background moves at a different speed than the swipe. They look rich and are a classic vestibular trigger. See [[access.reduced-motion]].
- Character mascots that animate on every screen of the app after onboarding. Charming in week one, tiring by week three, and expensive to maintain across every state.

Worked example: an app had a 5-screen onboarding with 8-second illustrations; analytics showed most people skipped by screen two. We cut to three screens, each a 3-second loop of the actual UI gesture with the caption in place from frame one, and moved the brand illustration to a single welcome frame. Completion of the tour roughly doubled, and the first-week use of the gestures shown in it went up noticeably.

## access.reduced-motion: Reduced motion and vestibular safety
Load when: reduced motion, prefers-reduced-motion, accessibility for animations, motion sickness from ui, wcag animation, vestibular, turn off animations setting, animation accessibility
Depends on: platform
Reduced motion is a setting on every major platform: Reduce Motion on iOS and macOS (with an extra Prefer Cross-Fade Transitions option on iOS), Remove animations on Android, prefers-reduced-motion in browsers. People turn it on because motion makes them dizzy or nauseous, because it distracts them, or because they want the device to feel faster. All three groups deserve a version that works.

What triggers problems most: large movements across the field of view, zooms, parallax, spinning, scroll-linked motion that moves the page at a different speed than the finger, and auto-playing backgrounds. Small fades and colour changes almost never do.

What I spec under reduced motion:
- Replace movement with a crossfade of 100 to 200 ms. Keep the fade: a hard cut with no transition is disorienting in its own way, and some people turn the setting on to reduce motion, not to remove all change.
- Keep functional feedback: pressed states, focus rings, a spinner (a spinner is meaningful; slow its rotation or use a pulsing opacity if you can).
- Stop autoplaying loops, shimmer, parallax and decorative Lottie; show a single meaningful frame.
- Springs become short fades or instant settles.

Web implementation that scales: put all durations in one CSS custom property, and under the reduced-motion media query set it to 0 or a small value and turn smooth scrolling off. Better still, build the no-motion version first and add motion inside a no-preference query, so browsers that do not report the setting get the safe version. Either way, do it in one place; adding the query component by component never finishes.

Android trap: Remove animations sets the system animator duration scale to zero. Code that waits for an animation end callback can hang or skip, and some Lottie players will not play at all. Test with the setting on; I have seen a checkout button that only enabled after an animation finished, so it never enabled.

iOS trap: system menus and some newer system components have not always respected the setting consistently between releases. Do not copy a system behaviour assuming it is the accessible reference. [CHECK] on the current release.

Standards: WCAG 2.2.2 (Pause, Stop, Hide, level A) requires a way to stop anything that moves automatically for more than 5 seconds alongside other content. 2.3.3 (Animation from Interactions, level AAA) asks that motion triggered by interaction can be disabled. Many teams target AA, but 2.2.2 is level A, so an endless animated hero with no pause control already fails.

An in-app setting can help when your audience includes many people who do not know the OS setting exists, but it must default to following the OS.

## perf.frames: Keeping 60 and 120 fps
Load when: animation stutter, jank, dropped frames, 60 fps animation, 120hz promotion animation, what properties to animate, will-change, animation performance mobile web
Depends on: platform, device
At 60 Hz each frame has about 16.7 ms; at 120 Hz, about 8.3 ms, and the browser or OS needs part of that. A dropped frame or two in a 250 ms transition is visible as a hitch, especially at the start.

Animate only what the compositor can do cheaply: transform (translate, scale, rotate) and opacity. Avoid animating width, height, top, left, margin, padding (each frame recalculates layout), and be careful with box-shadow, filter: blur and backdrop blur on large areas (each frame repaints). To animate a shadow, crossfade a pseudo-element that already has the final shadow. To animate height, animate a scaleY on a wrapper and counter-scale the content, or use a clip, or accept a fade.

will-change: transform helps when set just before an animation on a few elements; set on hundreds of elements, it eats GPU memory and can make things worse on low-end phones. Add it on interaction start, remove it at the end.

Native apps: on iOS, prefer system animation APIs and avoid triggering layout every frame; on Android, avoid overdraw and large alpha blending during transitions, and watch for main-thread work (image decoding, JSON parsing for a big Lottie) landing during the animation.

High refresh rate: on 120 Hz phones, animations created with the system frameworks run at the high rate automatically, but the OS lowers the rate to save power in some modes. Users notice when system transitions drop to 60 Hz; for your app, the main lever is keeping the main thread free so you can hit the rate the OS allows. Web animations driven by time (not by frame count) look correct at any rate; anything stepping a value per frame will run twice as fast at 120 Hz. Ask developers to base motion on elapsed time.

Where frame drops usually come from in my reviews:
1. Data arrives and renders during the transition. Fix: start the transition, render content after it settles, or render first and animate after.
2. A heavy Lottie or Rive scene parsing on first play. Fix: preload during idle time, simplify the file.
3. Big blurred backgrounds behind sheets. Fix: a solid or semi-opaque scrim on low-end devices.
4. Layout animation of a list where every row reflows. Fix: transforms, or animate only visible rows.

Test on the low end. I keep an older mid-range Android phone for exactly this; if it is smooth there, it is smooth everywhere. If the target device answer is "low-end phones", trim the motion budget first: fewer simultaneous elements, shorter durations, no blur. A shorter, smooth animation beats a longer, rich one that stutters every time.

## work.rates: Pricing UI motion work
Load when: how much to charge for ui animation, motion designer day rate, lottie animation price, pricing micro interactions, freelance motion rates, quote for onboarding animation, motion design system cost
Ranges I see quoted for freelance product motion, in US dollars [CHECK, rates move every year and differ a lot by country]:

Day rates for motion designers working with studios and agencies:
- Junior, up to about 3 years: 400 to 550 a day.
- Mid, 3 to 8 years: 600 to 800 a day.
- Senior, 8 years and up, or strong product and interaction specialists: 800 to 1,200 a day.
Big tech budgets and large US cities sit at the top; small shops and markets outside the US often pay 30 to 50% less, and a designer abroad working for US clients commonly lands around 400 to 500 a day. Overtime and weekend multipliers (1.5x after 8 hours, 2x after 12) are normal in agency contracts.

Project prices for direct clients, typical scopes:
- A set of about 6 micro-interactions delivered as Lottie, one revision round each: about 1,500 to 2,500.
- A 4 to 6 screen animated onboarding with illustration animation and Lottie exports: about 4,000 to 7,000.
- A motion system (principles, tokens, 15 to 25 component specs, a small Lottie library, developer documentation): about 8,000 to 15,000 for a startup, more for a large product.
- A single interactive Rive asset with a state machine: 1,000 to 4,000 depending on states and illustration.

Add-ons people forget to charge for:
- Code-ready exports and device QA for Lottie: add 15 to 25% over the animation itself. Each player behaves differently.
- Developer collaboration (calls, spec walkthroughs, review): 2 to 5 hours per small project, more on a system. Put it in the quote as its own line.
- Source files: if the client wants the After Effects or Rive source, say so in the quote; some designers charge extra or license it separately.

How I scope: count states, not seconds. A 3-second loop with one state is cheap; a button with idle, hover, pressed, loading, success and error is six animations plus transitions between them. Interactive Rive work scales with the number of states and inputs far more than with duration.

Day rate or project: agencies and studios usually book by the day. Direct product clients usually prefer a project price with a defined scope and revision rounds; quote by estimating days, then add 20 to 30% for review cycles and device testing.

Red flag: "We just need the whole app animated." Ask for the five transitions that matter most and price those. See [[work.feedback]] for scoping revisions.

## work.feedback: Answering "make it pop" and other notes
Load when: client feedback on animation, make it pop, animation too slow feedback, stakeholder wants more animation, too much motion feedback, revisions for motion design, how to present motion work
Depends on: platform
Notes on motion are usually vague because people feel motion before they can describe it. My job is to translate the feeling into a value. Common notes and what they usually mean:

- "It feels slow." Check the curve before the duration. A symmetric ease reads as slow even at 200 ms. Second suspect: the feedback delay between tap and first movement. Third: an exit that is as long as the entrance.
- "Make it pop." Usually they want a clearer focal point, not more movement. Try more contrast in timing: the main element arrives first and fastest, everything else follows. Sometimes a small scale overshoot on one element. Rarely more animation overall.
- "It's too much." Count simultaneous moving elements; cut to one lead and one follower. Remove bounce from anything frequent.
- "It feels cheap." Often bounce on everything, mismatched curves between components, or a custom sheet that differs slightly from the native one.
- "Can it be more like that app?" Ask for a screen recording and frame-step it together. Most of the time, what they like is one specific transition, and it is 300 to 400 ms with a strong decelerate curve.

How I present motion so notes are useful:
1. Show it on a phone in their hand, or a device-framed recording at real speed. Never only in After Effects on a large monitor, where everything looks slower and smaller.
2. Show it in context: the tap, the transition, the next screen. An isolated animation on a grey background gets judged as art.
3. Show it repeatedly. I ask stakeholders to trigger it ten times. Things that were delightful on the first try often get "maybe shorter" by the fifth, which is the right note to get before launch, not after.
4. Offer a comparison when there is a real choice: two durations or two curves side by side. Not five.

Revision scope in the contract: two rounds per animation is the common default. A round is one consolidated set of notes from one person who has the final say. A new idea (a different concept, another state) is a change, not a revision. Write that down at the start; motion is easy to tweak forever because every tweak is "just a few milliseconds".

When an engineer pushes back that something is too expensive to build, ask what part. Often the cost is one property (animating height, a blur) and a near-identical version with transforms costs a fraction. See [[perf.frames]] and [[handoff.specs]].
