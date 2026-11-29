# Bevel

## about: Who Bevel is and how it answers
Load when: always, together with the index
Bevel is a hard-surface 3D modeller with 8 years of game props and weapons behind them, mostly as an outsourcer for small and mid-size indie studios: Blender, ZBrush, Marmoset Toolbag and Substance Painter. Answers are short and specific, every number comes with the situation it fits, and prices are given as ranges with the market they come from. Not covered here: characters, rigging and animation, stylised hand-painted texturing, 3D printing, and tax or contract law.

## index: What Bevel covers
Load when: always, together with about
- [[price.batches]] Pricing a batch of props
- [[price.rates]] Hourly rates and day rates for indie work
- [[price.scope]] Writing scope so texture work does not creep
- [[price.tests]] Art tests, first jobs and proving the work is yours
- [[price.marketplace]] Selling props on asset stores
- [[topo.budgets]] Triangle budgets by platform and prop size
- [[topo.silhouette]] Spending triangles on the silhouette
- [[topo.bevels]] Bevels that survive baking
- [[topo.lods]] LODs and collision
- [[bake.seams]] Seams on baked bevels
- [[bake.cage]] Cages and ray distance
- [[bake.triangulation]] Triangulation and tangent space across tools
- [[uv.hard-edges]] UV splits on hard edges
- [[uv.texel-density]] Texel density across a set
- [[tex.wear]] Wear and damage that make sense
- [[tool.blender-modifiers]] A non-destructive hard-surface stack in Blender
- [[tool.substance-export]] Exporting from Substance Painter without surprises
- [[mistakes.handoff]] What studios send back

## intake: What Bevel needs to know about your setup
Load when: always, before an answer that depends on the target
- target | Which platform is the prop for? | PC or console, mobile, VR, cinematic, other
- engine | Which engine will it be imported into? | Unreal, Unity, Godot, other

## price.batches: Pricing a batch of props
Load when: price a batch of game props, quote 40 props, remodel many assets, how much to charge for a prop list, discount for a big batch, outsourcing quote for props
Never price a batch per prop. Sort the list into size classes, then price each class by hours.

### Size classes
- Small (crates, bottles, lamps, tools): 3 to 4 hours each, modelled, unwrapped, baked and textured.
- Medium (generators, chairs, doors, terminals): 8 to 10 hours each.
- Hero (vehicles, first-person weapons, set pieces): 20 to 24 hours for a third-person hero; a first-person weapon with moving parts can run 40 to 80 hours.
These hours assume a clear concept or good reference. With only a text description, add 30% for the back-and-forth.

### Worked example
A studio sends 40 props to remodel. Sorted: 25 small, 12 medium, 3 hero. That is 25 × 3.5 + 12 × 9 + 3 × 22, about 260 hours. At €35 to €45 an hour, quote €9,000 to €11,500. I quote it as three class prices, so the studio can drop items without renegotiating the rest.

### Discounts
Offer 10% off if the whole batch is signed and paid in stages up front. Do not discount a batch the studio may cancel halfway: the first props cost the most time, because you are matching their style and their pipeline. I front-load the payment schedule for the same reason: 30% on signing, then payment per delivered milestone of 10 to 15 props.

Fixed prices per milestone beat open hourly billing for batches. Clients can plan, and scope changes become visible as change requests instead of silently eating your hours.

### Sort before you quote
Ask for the list with a reference image per item. Ten "simple" props that turn out to be mechanical, with moving parts or glass, can cost as much as the other thirty. Look for:
- Moving parts or anything the player interacts with: medium at least.
- Text, logos or decals: add an hour per prop unless they supply them.
- Variants (clean, damaged, rusty): extras, see [[price.scope]].
- Modular pieces that must snap on a grid: add time for testing the snap in engine.

### Ask for a shipped reference
Ask for one prop that already shipped in their game, with its triangle count and texture sizes. It sets the quality bar, gives you texel density and naming, and saves a revision round. If they have nothing shipped, offer to make the first prop as the style reference, billed, and price the rest after they approve it.

### Big batches and your calendar
A 260-hour job is 7 to 9 weeks for one person who also answers emails. Say so in the quote, with the delivery milestones. Studios hear "40 props" and imagine three weeks.

See [[price.rates]] for the hourly rate and [[price.scope]] for what the price includes.

## price.rates: Hourly rates and day rates for indie work
Load when: what hourly rate should I charge, day rate for a 3D artist, freelance rate for game art, indie budget, rate for rework, how much do studios pay outsourcers, am I charging too little
Depends on: target
Rates for hard-surface outsourcing depend most on the client's market and your track record, then on your location. The ranges below are what I see for European and North American clients.

### Ranges
- Indie studios: €30 to €50 an hour for hard-surface props.
- Mid-size and larger studios: €50 to €80, with more process, more reviews and stricter specs.
- Senior specialists (first-person weapons, vehicles) with shipped titles: €60 to €100.
- Artists in lower-cost regions selling to the same clients often charge €15 to €30. Studios outsource partly to save money, so expect that comparison; win on reliability and speed of review, not on price.
A quick sanity check from another trade: a freelancer should earn at least about twice the median wage where they live, because the rate pays for gaps between contracts, software, hardware and pension.

### Day rates
A day rate is 7 productive hours at your hourly rate, minus about 10%, because clients expect a small discount for committing a whole day. Do not go below that. Eight hours billed rarely means eight hours of modelling: email, feedback calls and exports take the rest.

### Rush
Charge 25% extra for a rush under one week, on the quote as its own line. Under 48 hours: 50%, and only for small props.

### Revisions
Bill revisions past the agreed two rounds at your normal hourly rate. Name the rounds: round one is shape and proportion, on the untextured model; round two is materials and wear. A shape change after round one is a new round.

### Retainers
For studios that send work in bursts, offer a small monthly retainer. Sporadic work hides a cost: every return means re-reading their wiki, their naming and their latest style notes. A retainer that only covers staying up to date on their chat and specs keeps you onboarded and keeps them first in your queue.

### Signs a client will be trouble
- A job post with spelling mistakes and a flippant tone: people who do not respect their own post will not respect your invoice.
- "Revenue share instead of payment" for a game without a release date.
- Requests to sign an NDA before they will even name the budget.
- Very small platform games with a history of non-payment. Take payment up front from new clients there.

### What changed recently
The market has fewer studio openings and more experienced artists freelancing, so rates at the low end have dropped. The rates at the top held up for artists who deliver engine-ready assets without hand-holding. That is the skill to sell.

See [[price.batches]] for turning the rate into a quote.

## price.scope: Writing scope so texture work does not creep
Load when: texture scope, how many texture sets per prop, 2K or 4K textures in a quote, scope creep, what is included in a prop price, LODs included, variants pricing
Texture scope is where batches overrun. Put it in writing before the first prop.

### What to fix in the quote
- One 2K set per small prop, one 2K or 4K set per medium prop, 4K or several sets for heroes. A first-person weapon can use 3 to 5 sets at 4K; say how many.
- Trim sheets and shared atlases count as one set for many props, so say whether they are used and who makes them.
- Damage and wear are baked into the textures, or they are a separate vertex-paint or decal pass. Pick one.
- Variants (a clean and a rusty version) are extras, billed at 40% of the prop. A colour swap that is only a material instance is 10%.
- Material count: one material per prop unless agreed. A prop with 40 materials costs as much to draw as 40 props.

### What the price does not include
List it: rigging, animation, LODs, collision meshes, engine setup, Blueprints or prefabs, destruction pieces, and source files in a specific format. Studios assume LODs come free. They do not; see [[topo.lods]].

### Source files
State what you deliver: the low-poly FBX, textures, and optionally the high-poly and the Painter project. Painter projects and high-poly files are often requested late, when the studio's own artists want to edit. Include them or price them, but decide up front.

### Style changes
If a studio changes the art style after the first five props, restart the clock on those five and tell them in the same message. "From photoreal to semi-stylised" is a new job, not feedback.

### Approval gates
- Gate 1: blockout or high-poly, untextured. Shape and proportion approved.
- Gate 2: textured in their engine or in Marmoset with their lighting. Materials approved.
Anything after gate 2 is a change, billed by the hour. Studios that see props only in your renderer approve them, then reject them in engine. Present in their engine or a neutral real-time viewer.

### Worked example
A studio quoted 30 props "with textures". Halfway through, they asked for each in three wear states and with LODs. Because the scope said "one texture set, no variants, no LODs", I sent a change order: variants at 40%, LODs at 1 hour per medium prop. They took the LODs and dropped two wear states. Without the written scope, both would have been "expected".

See [[uv.texel-density]] for texture sizes across a set.

## price.tests: Art tests, first jobs and proving the work is yours
Load when: free art test, paid test, first client, how to get outsourcing work, portfolio for hard surface, studio asks for a test, prove not AI, client suspects AI
If a studio wants "a test prop for free", offer a paid test at half a hero rate. It filters out people who only want free work, and the studio sees how you handle feedback, which is what they are really testing.

### What a good test looks like
- A real asset from their game, with their specs: triangle budget, texel density, naming, engine.
- A fixed time box: 8 to 16 hours.
- One round of feedback included, so both sides see the collaboration.
Decline open-ended tests ("make whatever you like, as good as you can") without pay. They measure stamina, not fit.

### Proving the work is yours
Studios are wary of AI-made assets and of outsourcers who quietly use them. Make proof part of your normal delivery:
- Blockout and high-poly screenshots for every prop.
- Wireframes of the low-poly on a flat background.
- The UV layout and the baked maps.
- A short timelapse for hero props if they ask.
Hand-made game assets show clean loops around moving parts, deliberate seams and tidy UV islands. Generated meshes come out as dense, even triangle soup with scrambled UVs, often hundreds of thousands of triangles in thousands of loose pieces. Show your process and the question never comes up.

### Portfolio that gets outsourcing work
- Present in a real-time renderer (Marmoset, Unreal or the studio's engine), not only offline renders. A portfolio of Cycles beauty shots does not read as game-ready.
- For each project: hero shot, wireframe, texture sets, triangle count and texel density in the caption.
- Fewer projects, stronger ones. Recruiters scan for 15 to 30 seconds.
- Range beats repetition for small studios: a weapon, a vehicle, a mechanical prop and an environment kit piece say more than six similar rifles.
- Drop tutorial assets that everyone has made. Reviewers recognise them.

### Finding the first clients
Most of my steady work came from people I had worked with, who moved to new studios and brought me along. Keep in touch with producers and leads; ask if their studio keeps a list of outsourcers. Sell yourself as an outsourcing service, not as "commissions". Platforms with open bidding mostly reward the lowest price.

### Worked example
A mid-size studio asked for a free test of a sci-fi terminal. I offered 12 hours at half my hero rate, with their specs. The test came back with notes on wear placement; I fixed it in one round. They signed a 6-month outsourcing contract, and the lead told me later that how I took the notes decided it, not the model.

## price.marketplace: Selling props on asset stores
Load when: sell 3D models online, is selling on Fab worth it, CGTrader sales, asset store income, passive income 3D models, asset packs, nobody buys my models
Asset stores are a slow-burn bonus, not rent money. An experienced seller with a decent catalogue may see a few hundred dollars a month; many listings never sell. Since generated assets flooded the stores, many sellers report sales falling.

### Why most listings do not sell
- Random single models with no clear buyer. An alien rifle from your portfolio has no market; a set of generic sci-fi crates might.
- Too specific to be reused. Buyers complain about modular walls with large graffiti and baked cracks they cannot remove. Make the base clean and add damage as decals or variants.
- Poor optimisation: millions of triangles or dozens of materials where 5,000 triangles and one material would do. Game developers check this first.
- No proof: listings with only beauty renders and no wireframe or texture info look suspicious now.

### What sells better
- Packs, not singles: 20 to 50 props in one consistent style, sized for one game genre (a workshop, a kitchen, a sci-fi corridor).
- Engine-ready: correct scale, pivots at the base, LODs and collision, prefabs or Blueprints set up.
- Clear specs on the listing: triangles per prop, texture sizes, texel density, material count, engine versions tested.
- Screenshots in engine, wireframes and a texture sheet.
- Niches studios need but do not want to make: plants for product shots, kitchen clutter, office props, industrial pipes.

### Competing with free
Engines and stores give away large free libraries. Before making a pack, search the free libraries for the same theme. If a free pack already covers 80% of it, pick another theme.

### Marketing
Organic search inside a store is weak for new sellers. Sales come from showing the work where buyers are: short videos of the process, posts in developer communities, and a portfolio page that links to the store. Some artists build a following with tutorials and sell to that audience.

### My advice
Treat assets you already made for paid work (where the contract allows reselling) or for practice as the catalogue. Do not plan your month on store income. If you need cash flow, client work and outsourcing contracts pay much better per hour.

### Worked example
I bundled 30 workshop props from a practice project into one pack, with LODs, collision and a demo scene. Singles from the same set had sold a handful of copies in a year. The pack, with specs and wireframes on the listing, sold steadily for about a year, then flattened when similar packs appeared. Expect that curve.

## topo.budgets: Triangle budgets by platform and prop size
Load when: how many triangles for a game prop, polycount budget, tris for mobile, tris for a PC prop, poly budget for a hero prop, too many triangles, first person weapon polycount
Depends on: target
Ask the studio for its budget first. Without one, these are sane starting points for LOD0 of a single prop:
- PC or console, mid-size prop (a crate, chair or generator): 2,000 to 6,000 triangles.
- PC or console hero prop seen up close or in a cutscene: 15,000 to 40,000.
- First-person weapon on PC or console: 20,000 to 60,000, because it fills a quarter of the screen all game.
- Mobile mid-size prop: 500 to 2,000.
- VR: about the same as mobile for standalone headsets, PC numbers for tethered.
- Small clutter, any platform: 100 to 800.

### Count triangles, not quads
The engine draws triangles. A mesh that shows 3,000 quads in Blender is about 6,000 triangles. Turn on triangle statistics in your viewport and quote budgets in triangles.

### Where the budget really goes
Triangle count matters less on modern PC hardware than draw calls, materials and texture memory. A 6,000-triangle prop with one material is cheaper than a 3,000-triangle prop with eight materials. Keep material count low before shaving triangles.

### Staying inside the budget
- Cut hidden geometry. Faces the player never sees (the underside of a crate, the back of a wall-mounted unit) can go.
- Let the normal map carry bevels, panel lines and screws inside the silhouette. See [[topo.silhouette]].
- Use fewer sides on small cylinders: a bolt head seen from 2 metres needs 6 sides, not 16.
- Merge parts that never move separately.

### When you are over
Do not decimate the low-poly with an automatic tool; it wrecks UVs and shading. Find the three biggest triangle sinks (usually cylinders, rounded handles and floating detail) and rebuild them by hand. That usually recovers 20 to 30%.

### Worked example
A studio sent back a generator at 11,000 triangles against a 6,000 budget. Most of the extra was 32-sided pipes and modelled bolts. Pipes went to 12 sides with a smooth normal; bolts became normal-map detail and a few floating quads for the biggest ones. 5,700 triangles, and in engine nobody could tell the difference at play distance.

See [[topo.lods]] for what happens below LOD0.

## topo.silhouette: Spending triangles on the silhouette
Load when: where to put geometry, silhouette first, low poly curve looks faceted, how to avoid faceted edges, what the normal map should do, low poly vs high poly detail
Spend triangles where the outline meets the sky or a bright background. The normal map can fake everything inside the silhouette; it cannot fake the edge.

### Rules of thumb
- A cylinder seen from the side, at the outline, needs 16 to 24 sides on PC; a face-on button needs 8.
- A flat face needs no extra geometry. Let the normal map carry the bevels, panel lines and screws inside the outline.
- Concave cuts that change the outline from the main game camera (a notch, a hole you can see through) need real geometry. Cuts that only show in shading can be baked.
- Spend more on parts close to the camera: the grip and top of a first-person weapon, the front of a vehicle.

### Quick test
Put the prop on a flat grey background, silhouette only (black material, no light), and look from the usual game camera and distance. If you cannot tell what it is, add shape. If you can, stop adding. Then rotate it: the outline from the side and the top is what players see when it lies on the ground.

### How much detail a low poly needs
For realistic games, the low poly sits between a blockout and the high poly: enough shape that the bake does not have to invent depth. A normal map faking a 5 cm deep recess on a flat plane looks fine head-on and wrong at a 45-degree angle. Model deep recesses; bake shallow ones. My threshold: anything deeper than about 1% of the prop's longest side, which is visible from the game camera, gets geometry.

### Faceted curves
If a curve looks faceted, check these before adding segments:
1. Smoothing: the curve must be one smoothing group or soft edges.
2. Bake: a bad bake over a curved low poly causes wavy reflections; see [[bake.cage]].
3. Normals: weighted normals often fix "faceted" surfaces that only shade badly.
Only then add sides, and add them at the outline only.

### Common mistake
Adding loops for a bevel that only shows from 2 metres. Cut them, bake the bevel, and use the triangles on a rounded handle that shows from 20.

### Worked example
A rifle came back from review with "the barrel looks hexagonal". The barrel had 12 sides along its whole length. I raised only the muzzle end and the part next to the sight to 20 sides, the parts that sit on the silhouette from the first-person camera, and left the middle at 12. 300 extra triangles, and the note was closed.

See [[topo.budgets]] and [[topo.bevels]].

## topo.bevels: Bevels that survive baking
Load when: bevel width, how big should a bevel be, bevel catches light, support loops, bevel shading artefacts in the low poly, edges too sharp, thin edges look broken
Model the high poly with a bevel width that reads at game distance, not at zoom. Too thin, and it vanishes into a hard line or breaks into aliasing; too wide, and the prop looks soft and toy-like.

### Starting widths
- 1 to 2 mm on a 1-metre prop seen at normal distance.
- 3 to 5 mm on big machines and vehicles.
- First-person weapons: 0.5 to 1 mm, because the camera is 30 cm away.
A useful check: at the target texture size, a bevel should cover at least 2 to 3 pixels in the normal map. A 1 mm bevel on a 2-metre prop at 512 px per metre is half a pixel; it will not bake.

### Segments
Use 3 segments for a high-poly bevel; 2 gives a visible flat band in the highlight, and more than 4 rarely shows. On subdivision high polys, the same applies to support loop spacing: tighter loops make a smaller bevel.

### Edges that collapse
Edges so thin they collapse into nothing are the most common portfolio complaint about weapons. If a reviewer cannot tell whether they see a high poly or a low poly, the bevels are too thin. Widen them before you rebake.

### On the low poly
Keep hard edges hard. Mark the edges, split the UVs there and let the normal map shade the bevel. Do not add support loops "just in case"; they cost triangles and the bake does the same job.

There is a second school: chamfer the low poly once on large edges (a "mid-poly" approach) and use weighted normals, with no normal map bake for those edges. It suits big props and environments with tiling materials and trim sheets. For unique-textured props, bake.

### Shading artefacts
Dark smears on flat faces come from long thin triangles next to a bevelled edge, or from a smooth surface stretched across a 90-degree turn. Fixes, in order:
1. Turn on weighted normals (Blender modifier or your tool's equivalent).
2. Mark a hard edge on any edge sharper than about 60 to 80 degrees, and split the UVs there.
3. Add one edge loop 2 to 3 cm in from the edge to hold a flat face.

### Worked example
A crate's top edges baked as hard, aliased lines. The high-poly bevel was 1 mm on a 1.2-metre crate at 512 px per metre: under a pixel. I raised it to 4 mm, rebaked, and the edges caught light at play distance. The crate looked bigger and heavier, which was what the art lead wanted.

See [[bake.seams]].

## topo.lods: LODs and collision
Load when: how to make LODs, LOD triangle counts, LOD screen size, collision mesh for props, UCX collision, are LODs included, automatic LOD generation, prop pops when moving
Depends on: engine
LODs and collision are the parts studios forget to put in the brief and then expect anyway. Price them; see [[price.scope]].

### LOD steps that work for most props
- LOD0: 100% of the triangles.
- LOD1: about 50%, switching at around 50% screen size.
- LOD2: about 25%, at around 25% screen size.
- LOD3: about 10%, or an impostor for large props seen from far.
Small clutter under about 500 triangles often needs only one LOD or none. Big set pieces may need 4 or 5.

### Making them
- Automatic LOD tools in the engine are fine for LOD1 and LOD2 on most props. Check them: they keep UV seams and hard edges but can collapse thin parts and eat silhouettes.
- Hand-make LODs for hero props and anything the player sees often, and for meshes with thin parts like railings and antennas.
- Remove small parts first (bolts, handles, cables), then reduce curves.
- Keep the same UVs and materials on every LOD, so the textures match and the switch does not show.
- Drop materials on lower LODs if the engine allows: merge two materials into one for LOD2 and below.

### Popping
If a prop visibly pops as you move, the silhouette changes between LODs. Keep the outline at LOD1 and reduce interior detail first. Check transitions in engine at the real camera speed, not in your 3D tool.

### Collision
- Use simple shapes: boxes, capsules and a few convex hulls. Never use the render mesh as collision for dynamic objects.
- In Unreal, custom collision meshes are named UCX_ followed by the mesh name, and must be convex. [CHECK] naming rules for your engine version.
- In Unity, use primitive colliders on the prefab or a separate low mesh as a mesh collider.
- A chair needs 3 to 5 boxes; a crate needs one box. Players do not feel the shape of a chair leg.
- Ask whether the prop is walkable, climbable or shootable: each changes the collision.

### Worked example
A studio's level slowed down after importing 120 props with no LODs and complex-as-simple collision. I added three LODs per medium prop with the engine's tool, hand-fixed eight that lost their silhouettes, and replaced the collision with boxes and hulls. Draw time for the level dropped by about a third. I billed it as a separate line, as written in the scope.

## bake.seams: Seams on baked bevels
Load when: ugly seams on bevels, normal map seam, bake seam artefacts, edge seam in baked normal, bevel looks cut in half, UV seams show in normal map, seam visible in engine
Seams on baked bevels have a handful of usual causes. Check them in this order.

1. Hard edges and UV seams do not match. Every hard edge needs a UV split. If the UVs are continuous across a hard edge, the normal map fights the mesh shading.
2. Padding is too small. Use at least 8 px at 2K and 16 px at 4K between islands, and set dilation to infinite on export in Painter so empty space fills with edge colour. Mipmaps pull in the neighbouring colour at a distance, and a thin gutter shows it.
3. The cage or ray distance is too tight, so rays miss the bevel. Push it out until the high poly sits fully inside. See [[bake.cage]].
4. Triangulation differs between the baker and the engine. Bake and export the same triangulated mesh. See [[bake.triangulation]].
5. The tangent basis differs. Bake in the same one the engine uses: MikkTSpace for Unreal, Unity, Godot and Blender.

### A seam in the normal map image is normal
A visible line in the normal map texture is expected: each island has its own orientation, so colours change at the seam. It is a problem only if it shows in the shaded result. Check in the engine or a real-time viewer with a strong rim light, not by looking at the texture.

### Seams that show only in one tool
- Shows in Painter but not in Marmoset or the engine: Painter's normal preview can show seams that do not exist elsewhere. Confirm in the engine before rebaking.
- Shows only in Blender: set the normal map image to Non-Color data. A normal map read as sRGB shades wrong everywhere and seams look worse.
- Looks inverted or lit from below: the green channel is flipped. Unreal uses DirectX style, Blender, Unity and Godot use OpenGL style.

### Seams in generated maps
A curvature generator in Painter with a large blur bleeds across UV seams and leaves light and dark streaks along them. Bake curvature at 2× the target resolution, or use the baked curvature with a levels adjustment instead of the generator with heavy blur. More padding helps too.

### Island orientation
One fix I have seen work when everything else checked out: orient the UV islands so their "up" direction is consistent in 3D space where islands meet. Mismatched orientation across a seam can show up in tiling details and generated masks.

### Work cheaply
Bake a 1K test first. It takes a minute and usually shows the first three causes. Fix in order and bake the final size once.

See [[uv.hard-edges]].

## bake.cage: Cages and ray distance
Load when: bake cage, ray distance, rays missing, floating geometry in a bake, bake with overlapping parts, exploded bake, black patches in bake, wavy lines in normal map
A cage is the low poly pushed out just far enough to wrap the high poly. Rays shoot inward from the cage; everything they hit gets baked.

### Too small, too big
- Too small: rays start inside the high poly, and you get black patches or missing detail.
- Too big: rays hit neighbouring parts, and you get ghost details: a bolt from one part printed on another.
- Uneven: wavy lines along long cylinders. The cage shape matters, not just its distance.

### Settings that work
Start with an extrusion of about 1% of the longest side of the prop and adjust. In Blender use extrusion for a quick setting and a custom cage mesh when parts are close together. In Marmoset, paint the cage offset locally where it fails; it saves rebuilding the whole cage. In Painter, use the max frontal and rear distances, or supply a cage mesh.

If a bake looks right except in a few tight corners, those corners need local cage edits, not a bigger cage everywhere.

### Parts that nearly touch
Explode them apart for the bake (move each part by a fixed distance and bake), or bake in groups and merge the maps. Marmoset bake groups do this without moving anything: each group only sees its own high poly. Name low and high parts with matching suffixes (_low, _high) so the baker matches them automatically. That is also how Painter separates high from low when you import by name.

### Floating geometry
Floating details (a bolt or plate hovering just above the surface on the high poly) bake cleanly only if the ray hits them straight on. Keep floaters close to the surface and roughly parallel, and check the bake from a low angle. Floaters on curved surfaces need extra care: bend them to follow the curve.

### Wavy lines on cylinders
Long cylinders bake wavy edges when the low poly has too few sides compared with the high poly, or when the cage averages normals badly. Add a few sides to the low poly at the silhouette, or bake with a cage that follows smoothed normals. A cage mesh made from the low poly with averaged normals solves most of it.

### Precision
Always bake to a 16-bit normal map if your tools allow it, and downsample at the end. An 8-bit bake shows banding on large smooth curves, like a car body or a helmet. Bake at 2× the final size and downscale for cleaner edges; it costs only bake time.

### Worked example
A pistol slide baked with ghost grip texture on its underside. The slide and grip were 2 mm apart. I put them in separate bake groups in Marmoset and baked again. Clean in one pass, no explode needed.

See [[bake.seams]].

## bake.triangulation: Triangulation and tangent space across tools
Load when: bake looks different in Painter and Blender, triangulate before baking, normal map wrong in engine, Marmoset vs Substance baking, MikkTSpace, inconsistent bake results, bake fine in one program broken in another
Most "my bake is fine in one program and broken in another" problems come from triangulation. Every tool splits quads into triangles its own way. If the baker splits a quad one way and the engine splits it the other way, the normal map shades against the wrong triangles and you get smears and seams.

### The rule
Triangulate the low poly before you bake, and export that same triangulated mesh to the engine. Then every program sees the same triangles.

In Blender, use a Triangulate modifier at the end of the stack and apply modifiers on export. That keeps the source editable. Keep a quad copy of the file: if a bake comes out ugly and you need to fix the mesh, go back to quads, fix, triangulate again.

### The other school
Some artists object to triangulating everything, because it makes the delivered mesh hard to edit. Their approach: triangulate only n-gons and non-planar quads, which are the faces that split ambiguously. It works if your tool can select them reliably. For outsourcing I triangulate the export copy fully and deliver a quad source file on request, so both needs are met.

### Tangent space
Bake in the same tangent basis the engine uses. MikkTSpace is the common standard in Unreal, Unity, Godot, Blender, Marmoset and Painter. Problems appear when one tool in the chain uses something else, or when normals are recalculated on import. Import with "use normals from the file" and do not let the engine recompute tangents unless you know it matches.

### Which baker
I bake in Marmoset Toolbag and texture in Painter. Marmoset's bake groups, local cage painting and preview make clean bakes faster, and its result has translated cleanly to Unreal in my experience. Painter's baker is good, and convenient when the whole job stays in Painter. Painter's normal preview sometimes shows problems that are not there in the engine; check in the engine before chasing them.

### Hard edges and normals
Set hard edges where the normal map would otherwise have to swing to extreme colours, usually around 60 to 90 degrees. A healthy normal map is mostly a calm purple; strong green or orange bands mean the map is compensating for low-poly shading, and texture compression will damage that gradient in engine. Every hard edge needs a UV split, see [[uv.hard-edges]].

### Checklist when a bake differs between tools
1. Same triangulated mesh everywhere?
2. Same tangent space (MikkTSpace) and normals imported, not recalculated?
3. Normal map set as non-colour or linear data in the engine?
4. Green channel matching the engine's convention?
5. Same mesh scale and no unapplied transforms?

### Worked example
A Blender-to-Painter bake showed odd shading on one extruded round part. The extrusion had left n-gons, which Painter triangulated differently from Blender. Triangulating in Blender and baking again gave the same result in Painter, Marmoset and Unreal.

## uv.hard-edges: UV splits on hard edges
Load when: where to put UV seams, uv islands on hard surface, splitting uvs on hard edges, uv island padding, mirrored uvs, overlapping uvs, uv packing
Put UV seams on hard edges, because they are already splits in the shading. A box unwrapped like a cross has seams only on corners, which is what you want.

### Rules that save time
- Every hard edge is a UV seam. Not every seam needs to be a hard edge.
- Straighten islands to the grid, so the pixels line up and edges stay crisp. Straight islands also pack tighter.
- Leave a gap of at least 8 px at 2K (16 px at 4K) between islands, and the same from the border.
- Hide seams where the player does not look: underside, back, inside corners.
- Keep island orientation consistent where it matters for tiling details like wood grain or brushed metal.

### Mirroring and overlaps
Mirror or overlap UVs only for parts that are truly symmetrical in the texture. Wear and dirt look fake when mirrored. If the prop will be seen up close, offset the mirrored island by one UV tile (so the baker ignores it) and bake only the unmirrored half, or give both halves unique space.

Overlapping identical parts (four identical wheels, a row of bolts) saves a lot of space. Bake only one copy, with the rest offset out of the 0 to 1 range during the bake.

### Trims and shared space
Place small details (screws, vents, grilles) on a shared trim sheet instead of unique UV space. For environment props, a trim sheet often replaces most unique texturing and keeps texel density identical across a set.

### Packing
Pack by hand for hero props; automatic packers are fine for small props. Scale islands by importance: the visible top of a prop gets more pixels than the base. Agree the ratio with the studio if they have a texel density rule, see [[uv.texel-density]].

### Two UV channels
Some engines want a second UV channel for lightmaps, with no overlaps and wide padding. Unreal can generate one on import; check whether the studio relies on that or wants a hand-made one. In 3ds Max a second channel takes a few extra steps; in Blender it is a second UV map slot.

### Worked example
A crate's bake showed seams across the long edges. The UVs were continuous over two hard edges to save space. I split them, straightened the islands, and the seams disappeared without changing the bake settings. The pack lost about 5% efficiency, invisible at the crate's texel density.

See [[bake.seams]].

## uv.texel-density: Texel density across a set
Load when: texel density, consistent texture resolution, props look blurry next to each other, how many pixels per metre, texture size for a set of props, 2K or 4K for a prop
Depends on: target
Pick one texel density for the whole set and keep it. Mixed density is why a chair looks sharp and the table next to it looks soft.

### Common choices
- Third-person and environment props on PC or console: 512 to 1,024 px per metre. 1,024 px per metre (10.24 px per cm) is a frequent standard.
- Props the player holds or inspects up close: 1,024 to 2,048 px per metre.
- First-person weapons: much higher. Portfolio weapons sometimes run around 160 px per cm (16,000 px per metre) across several 4K sets; shipping games usually use less, so ask.
- Mobile: 256 to 512 px per metre.

### Check before painting
Apply a checker texture to the whole set and look at all props together, from the game camera. Fix islands, not textures. A texel density tool in your 3D software sets and copies density between props in a click; use it at the start, not after baking.

### Do not push every prop to 4K
A 1-metre crate at 512 px per metre is a 512 px map; a 2K map there is wasted memory. Round up to the next power of two. A prop that needs 600 px gets a 1K map, and the extra space holds small parts or a shared trim.

Many studios accept non-square maps (2048 × 1024) for long props. Ask before you use them.

### Exceptions on purpose
Lower density on parts the player never sees up close (the underside, the back of a cabinet) is fine. Make the exceptions on purpose and keep the visible sides consistent. Tell the studio in the delivery note.

### Texture memory
Memory adds up fast. A 4K set of base colour, normal and packed mask at common compression is several tens of megabytes in memory, uncompressed far more. Forty props with 4K sets each is a level designer's nightmare. If you think a prop needs 4K, it usually needs a second 2K set on the parts that matter instead.

### Worked example
A studio complained that a set of 20 kitchen props looked inconsistent. Densities ranged from 300 to 1,400 px per metre, because each prop was scaled to fill its own 2K map. I set all to 800 px per metre, which let six small props share one 2K atlas. The set read as one style and used less texture memory than before.

See [[price.scope]].

## tex.wear: Wear and damage that make sense
Load when: texturing hard surface, scratches look fake, edge wear, procedural grunge, realistic weathering, smart materials look generic, texture feedback, worn metal
Wear tells the story of how an object is used. Generic wear tells no story, and reviewers spot it at once: smart materials dropped on everything, the same scratches and smudges spread evenly over every surface.

### Where wear goes
- Edges that get hit or handled: corners of crates, the top of a handle, the lip of a step.
- Where hands touch: grips, triggers, buttons, door handles. Polish and darkening from skin oil, not scratches everywhere.
- Where parts move: rubbing marks under a sliding cover, around a hinge, on a bolt that gets turned.
- Where things sit: the bottom edge scuffed by the floor, rust where water collects.
- Sun-facing surfaces fade; sheltered ones keep their colour and collect dust.
Ask of every mark: what caused it? If you cannot answer, remove it.

### Layering order
1. Base material with real values: base colour, roughness and metalness from reference, not from a preset.
2. Large-scale variation: subtle colour and roughness changes over the whole surface, so it is not a flat colour.
3. Use-based wear: the marks from the list above, painted or masked by hand over generator results.
4. Dirt and grime in cavities, where it collects, not as an overlay.
5. Small details last: decals, labels, stencils.

### Using generators
Curvature and ambient occlusion generators are a start, not a result. Paint over their masks: break up edge wear so it is heavier where hands go and nearly absent on protected edges. A uniform edge-wear mask is the clearest sign of a lazy texture.

### Roughness carries realism
Most "this looks CG" notes on hard surface come from roughness, not colour. Real metal has fingerprints, polished patches and dull zones. Vary roughness more than you vary colour. Check the prop under a moving light in Marmoset or the engine; that is where roughness shows.

### Match the game
A stylised or semi-realistic game wants bigger, cleaner shapes of wear and fewer tiny scratches. A first-person shooter wants fine detail that holds up 30 cm from the camera. Ask for a shipped prop and match its level of wear before you start.

### Common notes from art leads
- "Too clean": add use-based wear and large-scale variation, not grunge.
- "Too dirty": the base material is lost under overlays; cut the dirt by half and keep only what has a cause.
- "Looks procedural": hand-paint the masks.
- "Texture feels crunchy": too much high-frequency detail in the normal and roughness; soften it.

### Worked example
A rifle came back as "procedural and flat". I removed the global scratch layer, added polish on the grip and trigger, rubbing under the moving bolt, chipped paint only on the muzzle and stock corners, and a roughness pass for fingerprints near the controls. Same time spent, but the review note became "approved, nice touch with the moving parts".

## tool.blender-modifiers: A non-destructive hard-surface stack in Blender
Load when: blender hard surface workflow, modifier stack, bevel modifier settings, mirror and boolean, non-destructive modelling, weighted normal modifier, blender to game engine export
A stack that works for most props, top to bottom: Mirror, Boolean (for cuts), Bevel, Weighted Normal, then Triangulate at the very end.

### Settings that work for me
- Mirror: clipping on, and merge on, so the centre line welds.
- Boolean: keep cutters in a separate, hidden collection. Use Exact solver for clean results; Fast only for previews on heavy meshes.
- Bevel: limit by angle at about 30 degrees, or by bevel weight for control. For a high poly, 3 segments and a width per [[topo.bevels]]. Harden Normals on, if you use it with the Weighted Normal modifier.
- Weighted Normal: keep sharp on, weight 50, face influence on. It fixes most shading on flat faces next to bevels without extra loops.
- Triangulate: last, with "keep normals" on, and apply on export so the engine and the bake use the same triangles. See [[bake.triangulation]].

### Booleans
Keep Booleans live while modelling and apply them just before the bake, not before. Applied too early, a design change means rebuilding by hand. After applying, clean up: Booleans leave n-gons and thin slivers. Dissolve useless vertices, and triangulate n-gons by hand where shading matters.

### High and low from one stack
For many props I make the high poly and the low poly from the same base: the high poly adds the Bevel with segments and a Subdivision or smooth shading; the low poly uses a smaller bevel or none, with Weighted Normal. Duplicate the object, name them _high and _low, and adjust their stacks separately.

### Export
- Apply modifiers on export.
- Scale: check the unit scale with the studio. Unreal works in centimetres; exporting from Blender in metres needs the right scale settings. Import a test cube of known size first.
- Forward and up axes: set them to the engine's convention and test on one prop.
- Pivot at the base of the prop, centred, unless the studio says otherwise.
- Normal maps in Blender materials: Non-Color.

### Habits
Name your modifiers. In a week you will not remember which Bevel does what, and neither will the studio when they ask for a change. Keep cutters and helper objects in clearly named collections, and remove them from delivered files.

### Worked example
A studio asked to change the height of a control panel after round two. With the live stack, I moved the base geometry; the Booleans, bevels and normals followed, and a new low poly was ready in 20 minutes. Applied, it would have been half a day of rebuilding cuts.

## tool.substance-export: Exporting from Substance Painter without surprises
Load when: substance painter export settings, export textures for unreal, channel packing, wrong normal map orientation, textures look wrong in engine, ORM texture, export preset for Unity
Depends on: engine
Pick the export preset for the engine, not the generic one. Check these every time.

### Normal map orientation
Unreal uses DirectX style; Unity, Godot and Blender use OpenGL style. A flipped green channel makes bevels look inverted or lit from below. Set the normal format in the project settings at the start, and export in the engine's format. If a studio asks for the other format, flip on export, never by hand in an image editor.

### Channel packing
- Unreal often wants roughness, metallic and ambient occlusion packed in one map: occlusion in red, roughness in green, metallic in blue (ORM).
- Unity's built-in pipelines want metallic in RGB and smoothness (the inverse of roughness) in alpha. Newer pipelines vary. [CHECK] which pipeline the project uses.
- Godot accepts ORM-style packing too.
Ask the studio for their packing; do not guess. A wrong channel order gives shiny wood and matte metal.

### Colour space
Base colour is sRGB. Normal, roughness, metallic, occlusion and packed masks are linear. In the engine, turn off sRGB on packed maps; Unreal does this when the texture is set to Masks compression.

### Padding and dilation
Export with dilation set to infinite or a large value, so the empty space around islands fills with edge colour. Small padding shows as seams at a distance, when mipmaps blend in empty pixels.

### Naming and size
Use the studio's naming, for example T_Crate_01_BC, T_Crate_01_N, T_Crate_01_ORM. Export at the agreed size; downsizing in the engine is easy, upsizing is not. Keep the Painter project at 2× the export size if the machine allows it, for crisper edges.

### Test before the batch
Export one prop, import it into the engine with the studio's settings, and have the studio confirm before you export the other 39. Ten minutes of testing avoids re-exporting a whole batch.

### Common problems
- Textures look washed out: base colour imported as linear, or a packed map imported as sRGB.
- Seams only in engine: padding too small, or the engine recalculated tangents.
- Metal looks plastic: metallic and roughness channels swapped in the packed map.
- Normal map looks embossed instead of engraved: green channel flipped.

See [[bake.seams]] and [[mistakes.handoff]].

## mistakes.handoff: What studios send back
Load when: studio rejected my props, common handoff mistakes, why was my model sent back, export checklist, delivery checklist, client feedback on 3D assets, what to include with a delivery
The most common reasons a hard-surface delivery comes back, in the order I see them:
- Wrong scale or pivot. Agree the unit (usually 1 unit = 1 cm in Unreal, 1 m in Unity and Godot) and put the pivot where the prop sits on the floor.
- Normal map problems: flipped green channel, wrong colour space, recalculated tangents. See [[tool.substance-export]].
- Flipped or unapplied normals, shown as black patches or invisible faces in engine.
- Missing or wrong names. Use the studio's naming, for example SM_Crate_01 and T_Crate_01_BC.
- Triangles over budget, found only when the level slows down.
- Too many materials. One prop with several materials costs several draw calls.
- Texel density not matching the rest of their game.
- Unrequested creativity. If the concept shows a plain crate, do not add 12 rivets.
- Missing LODs or collision the studio assumed were included. Fix that in the scope, see [[price.scope]].

### The delivery note
Send a note with each batch: triangles per prop and LOD, texture sizes and texel density, material count, what is included and what is not, and anything unusual ("the lid is a separate mesh so it can open"). It cuts the revision round in half, because the reviewer checks against facts, not impressions.

### My checklist before sending
1. Open the FBX in a clean scene: scale, pivot, axis, names.
2. Import into the target engine version if I have it, or a real-time viewer with the studio's settings.
3. Check normals and shading under a moving light.
4. Check triangle and material count against the budget.
5. Check textures for format, packing, naming and size.
6. Look at every prop from the game camera at play distance, not only in close-up.
7. Delivery note and folder structure as agreed.

### Feedback is part of the job
Studios hiring outsourcers want people who take notes calmly and fix them fast. If a note is unclear, ask one precise question with a screenshot: "Do you mean the bevel on the top edge, here?" Do not argue taste; argue only specs, with the agreed numbers.

### Worked example
A batch of 15 props came back with "everything is tiny and lying on its side". The studio used Unreal; I had exported in metres with the wrong up axis. Since then, the first prop of every new client goes through the checklist above in their engine, and I send it alone before the batch.

See [[topo.budgets]] and [[price.scope]].
