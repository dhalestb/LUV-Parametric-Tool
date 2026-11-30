import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GRAPHIC } from "./graphicStyle.ts";
import { legendFromLayers, projectLayers } from "./boardEvidence.ts";
import { presentLayers, presentationEmptyNote } from "./presentEvidence.ts";
import { boxPatch, PALETTE, squarePatch, type EvidenceLayer } from "./v4/evidence.ts";

function layer(partial: Partial<EvidenceLayer> & Pick<EvidenceLayer, "id" | "kind">): EvidenceLayer {
  return {
    label: partial.label ?? partial.id,
    color: partial.color ?? PALETTE.gold,
    status: partial.status ?? "measured",
    components: partial.components ?? [],
    lineStyle: partial.lineStyle ?? "solid",
    shown: partial.shown ?? 1,
    total: partial.total ?? 1,
    ...partial,
  };
}

describe("presentLayers", () => {
  it("labels only the visible targets drawn at each viewpoint and the traced spine length on each floor", () => {
    const arrows = layer({ id:"vc-gathering-arrows", kind:"arrow", arrows:[
      {a:[1,2,0],b:[3,0,0]}, {a:[1,2,0],b:[0,3,0]}, {a:[1,2,10],b:[3,0,10]},
    ]});
    const spine = layer({ id:"ca-spine", kind:"polyline", polylines:[
      [[0,0,0],[3,0,0],[3,4,0]], [[0,0,10],[3,4,10]], [[0,0,20]],
    ]});
    const targets = presentLayers([arrows], "visuallyConnected");
    const routes = presentLayers([spine], "circulationActivated");
    assert.deepEqual(targets[0].dimensions?.map(d=>[d.a,d.text]), [
      [[1,2,0],"2 visible targets shown"], [[1,2,10],"1 visible target shown"],
    ]);
    assert.deepEqual(routes[0].dimensions?.map(d=>d.text), ["7 ft spine","5 ft spine"]);
    const drawn = [...targets,...routes];
    assert.deepEqual(projectLayers(drawn, ([x,y])=>[x,y], null, {showLabels:false}).flatMap(o=>o.labels), []);
    assert.deepEqual(legendFromLayers(drawn).map(l=>l.label), ["Sightlines to gathering candidates","Movement spine"]);
    assert.equal(arrows.dimensions, undefined);
    assert.equal(spine.dimensions, undefined);
  });
  it("rounds vertical integration samples and smooths paths without changing source evidence", () => {
    const triangles = Float32Array.from([0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 0, 0, 2, 2, 0, 0, 2, 0]);
    const source = [layer({ id: "vi-levels", kind: "patch", triangles }), layer({ id: "vi-chain", kind: "polyline", polylines: [[[0, 0, 0], [2, 0, 0], [2, 2, 2]]] })];
    const result = presentLayers(source, "verticallyIntegrated");
    assert.equal(source[0].triangles?.length, 18);
    assert.equal(result[0].triangles?.length, 180);
    assert.equal(result[0].hideInternalEdges, true);
    assert.ok((result[1].polylines?.[0].length ?? 0) > 3);
    assert.deepEqual(result[1].polylines?.[0].at(-1), [2, 2, 2]);
  });
  it("shows score evidence by default with short legend names and keeps clearance separate", () => {
    const layers = [
      layer({ id: "vi-scoring-void", kind: "patch", components: ["Vertical Void Continuity"] }),
      layer({ id: "vi-void", kind: "volume", components: ["Vertical Void Continuity"] }),
      layer({ id: "vi-sight", kind: "segment", components: ["Vertical Visual Connectivity"] }),
      layer({ id: "vi-double-height", kind: "patch", components: ["Double-height areas"] }),
      layer({ id: "vi-double-volume", kind: "volume", components: ["Double-height areas"] }),
      layer({ id: "vi-chain", kind: "polyline", components: ["Vertical Circulation"] }),
      layer({ id: "vi-potential", kind: "segment", status: "potential", components: ["Vertical Circulation"] }),
    ];
    const scored = presentLayers(layers, "verticallyIntegrated", { componentFocus: "Score evidence" });
    assert.deepEqual(scored.map(item => item.id), ["vi-scoring-void", "vi-sight", "vi-chain", "vi-potential"]);
    assert.deepEqual(presentLayers(layers, "verticallyIntegrated"), scored);
    assert.deepEqual(presentLayers(layers, "verticallyIntegrated", { componentFocus: "all" }), scored);
    assert.deepEqual(legendFromLayers(scored).map(item => item.label), ["Void footprint", "Cross-level sightlines", "Verified circulation routes", "Potential level links"]);
    assert.deepEqual(presentLayers(layers, "verticallyIntegrated", { componentFocus: "Double-height areas" }).map(item => item.id), ["vi-double-volume"]);
    assert.deepEqual(presentLayers(layers, "verticallyIntegrated", { componentFocus: "Vertical Void Continuity" }).map(item => item.id), ["vi-void"]);
    assert.deepEqual(presentLayers(layers, "verticallyIntegrated", { componentFocus: "Vertical Visual Connectivity" }).map(item => item.id), ["vi-sight"]);
  });
  it("anchors vertical statistics to the model and lets Numbers hide them without changing the legend", () => {
    const segment = { a: [0,0,0], b: [10,4,8] } as const;
    const source = [
      layer({id:"vi-scoring-void",kind:"patch",triangles:Float32Array.from(squarePatch([1,2,3],2)),
        label:"Scoring void footprint · 200 ft² · 5 detected levels · open to sky"}),
      layer({id:"vi-sight",kind:"segment",segments:Array.from({length:20},()=>({a:[...segment.a],b:[...segment.b]})),total:1256}),
      layer({id:"vi-potential",kind:"segment",components:["Vertical Circulation"],segments:[{a:[0,0,0],b:[0,0,8]}],total:4}),
    ];
    const drawn = presentLayers(source,"verticallyIntegrated");
    const project = (showLabels:boolean) => projectLayers(drawn, ([x,,z])=>[x,z], null, {showLabels});
    assert.deepEqual(project(true).flatMap(o=>o.labels.map(l=>l.text)), [
      "200 ft² · 5 levels · open to sky","12 of 1,256 clear sightlines shown","4 potential links",
    ]);
    assert.deepEqual(project(false).flatMap(o=>o.labels),[]);
    assert.deepEqual(legendFromLayers(drawn).map(l=>l.label),["Void footprint","Cross-level sightlines","Potential level links"]);
    assert(source.every(l=>l.dimensions===undefined));
  });
  it("joins double-height spaces only along overlapping clearances and preserves steps and gaps", () => {
    const boxes = Float32Array.from([
      boxPatch([0, 0, 0], [1, 1, 48]),
      boxPatch([1, 0, 0], [2, 1, 16]),
      boxPatch([1, 0, 24], [2, 1, 48]),
      boxPatch([2, 0, 0], [3, 1, 16]),
      boxPatch([4, 0, 0], [5, 1, 16]),
    ].flat());
    const original = boxes.slice();
    const source = layer({ id: "vi-double-volume", kind: "volume", components: ["Double-height areas"], triangles: boxes, shown: 5, total: 5 });
    for (const mergeFaces of [false, true]) {
      const options = { mergeFaces, componentFocus: "Double-height areas" };
      const [volume] = presentLayers([source], "verticallyIntegrated", options);
      assert.equal(volume.color, PALETTE.cyan);
      assert.equal(volume.opacity, GRAPHIC.fill.primary);
      assert.equal(volume.hideInternalEdges, true);
      assert.equal(volume.shown, 5);
      const sharedFaceHeights: number[][] = [];
      const mesh = volume.triangles!;
      for (let i = 0; i < mesh.length; i += 9) {
        const xs = [mesh[i], mesh[i + 3], mesh[i + 6]];
        const zs = [mesh[i + 2], mesh[i + 5], mesh[i + 8]];
        if (xs.every(x => x === 1)) sharedFaceHeights.push([Math.min(...zs), Math.max(...zs)]);
        assert.ok(Math.max(...xs) <= 3 || Math.min(...xs) >= 4, "A horizontal gap stays open");
        if (xs.some(x => x > 1 && x < 2)) {
          assert.ok(Math.max(...zs) <= 16 || Math.min(...zs) >= 24, "Separate stories retain their gap");
        }
      }
      assert.deepEqual(sharedFaceHeights, [[16, 24], [16, 24]], "Only the exposed height of the shared wall is drawn");
      assert.ok(!volume.segments?.some(({ a, b }) => a[0] === 1 && b[0] === 1 && a[2] === b[2] && [0, 48].includes(a[2])));
      const [overlay] = projectLayers([volume], ([x, , z]) => [x, z], null, { showEdges: false, patchLimit: 1 });
      assert.equal(overlay.polygons.length, mesh.length / 9);
      assert.equal(overlay.lines.length, 0);
      assert.equal(overlay.perimeterOnly, true);
    }
    assert.deepEqual(boxes, original);
  });
  it("does not mutate source layers and restyles from the shared graphic roles", () => {
    const source = layer({
      id: "ov-qualifying",
      kind: "patch",
      label: "Qualifying sheltered clearance > 5 ft (measured)",
      color: PALETTE.gold,
      components: ["Sheltered Clearance Share"],
      opacity: 0.55,
    });
    const presented = presentLayers([source], "openVolume");
    assert.equal(source.color, PALETTE.gold);
    assert.equal(source.label.includes("Qualifying"), true);
    assert.equal(presented.length, 1);
    assert.equal(presented[0].color, GRAPHIC.colors.connection);
    assert.equal(presented[0].label, "Qualifying clear floor");
  });

  it("toggles field measurements independently while retaining the measured surfaces and source labels", () => {
    const point: [number, number, number] = [1, 2, 3];
    const texts = ["13 ft²", "98 ft³", "24% of qualifying floor"];
    const field = layer({ id: "ov-field", kind: "patch", dimensions: texts.map(text => ({ a: point, b: point, text })) });
    const volumeLayer = layer({ id: "ov-field-volume", kind: "volume" });
    for (const area of [true, false]) for (const volume of [true, false]) for (const share of [true, false]) {
      const result = presentLayers([field, volumeLayer], "openVolume", { openVolumeMarkers: { area, volume, share } });
      assert.deepEqual(result.map(item => item.id), ["ov-field", "ov-field-volume"]);
      assert.deepEqual(result[0].dimensions?.map(item => item.text), texts.filter((_, i) => [area, volume, share][i]));
    }
    assert.deepEqual(field.dimensions?.map(item => item.text), texts);
  });

  it("hides Open Volume diagnostics and keeps only sheltered clearance", () => {
    const layers = [
      layer({ id: "ov-qualifying", kind: "patch", total: 4 }),
      layer({ id: "ov-void", kind: "patch", total: 2 }),
      layer({ id: "ov-exposed", kind: "patch", status: "excluded", total: 3 }),
    ];
    const presented = presentLayers(layers, "openVolume");
    assert.deepEqual(presented.map((item) => item.id), ["ov-qualifying"]);
  });

  it("routes recorded Open Volume labels to their component views and respects the marker switches", () => {
    const point: [number, number, number] = [1, 2, 3];
    const texts = ["13 ft²", "98 ft³", "24% of qualifying floor"];
    const layers = [
      layer({ id: "ov-field", kind: "patch", components: ["Continuous Field"], dimensions: texts.map(text => ({ a: point, b: point, text })) }),
      layer({ id: "ov-qualifying", kind: "patch", components: ["Sheltered Clearance Share"] }),
      layer({ id: "ov-volume", kind: "volume", components: ["Clearance Volume"] }),
      layer({ id: "ov-void", kind: "patch", components: ["Open Void Share"] }),
    ];
    const labels = (componentFocus: string, openVolumeMarkers = { area: true, volume: true, share: true }) =>
      presentLayers(layers, "openVolume", { componentFocus, openVolumeMarkers }).flatMap(layer => layer.dimensions?.map(label => label.text) ?? []);
    assert.deepEqual(labels("Continuous Field"), [texts[0], texts[2]]);
    assert.deepEqual(labels("Sheltered Clearance Share"), [texts[0], texts[2]]);
    assert.deepEqual(labels("Sheltered Clearance Share", { area: false, volume: true, share: true }), [texts[2]]);
    assert.deepEqual(labels("Clearance Volume"), [texts[1]]);
    assert.deepEqual(labels("Clearance Volume", { area: true, volume: false, share: true }), []);
    assert.deepEqual(labels("Open Void Share"), []);
    assert.deepEqual(labels("all"), texts);
  });

  it("joins sampled Open Volume fills across shared edges and keeps floor openings and levels separate", () => {
    const footprintCells = Array.from({ length: 9 }, (_, i): [number, number, number] => [i % 3, Math.floor(i / 3), 0])
      .filter(([x, y]) => x !== 1 || y !== 1);
    const footprint = Float32Array.from([...footprintCells, [0, 0, 10]].flatMap(([x, y, z]) => squarePatch([x, y, z], 1)));
    const rawBox = Float32Array.from(boxPatch([-0.45, -0.45, 0.05], [0.45, 0.45, 7.5]));
    const source = [
      layer({ id: "ov-field", kind: "patch", triangles: footprint, total: 9 }),
      layer({ id: "ov-volume", kind: "volume", triangles: rawBox, total: 9, components: ["Clearance Volume"] }),
    ];
    const [floor] = presentLayers(source, "openVolume", { componentFocus: "Continuous Field" });
    const [volume] = presentLayers(source, "openVolume", { componentFocus: "Clearance Volume" });
    assert.equal(floor.hideInternalEdges, true);
    assert.equal(volume.hideInternalEdges, true);
    assert.equal(volume.opacity, GRAPHIC.fill.primary);
    assert.equal(volume.shown, 9);
    const hasEdge = (x: number, ys: number[], z: number) => floor.segments?.some(({ a, b }) =>
      a[0] === x && b[0] === x && ys.includes(a[1]) && ys.includes(b[1]) && Math.abs(a[2] - z) < 0.001);
    assert.equal(hasEdge(0.5, [-0.5, 0.5], 0.03), false, "Adjacent floor cells share their fill without an interior outline");
    assert.equal(hasEdge(0.5, [0.5, 1.5], 0.03), true, "The opening retains its boundary");
    assert.ok(floor.segments?.some(({ a, b }) => a[2] > 10 && b[2] > 10));
    const volumeFloats = volume.triangles!;
    for (let i = 0; i < volumeFloats.length; i += 9) {
      const heights = [volumeFloats[i + 2], volumeFloats[i + 5], volumeFloats[i + 8]];
      assert.ok(Math.max(...heights) < 8 || Math.min(...heights) > 10, "The shell does not bridge levels");
      const x = (volumeFloats[i] + volumeFloats[i + 3] + volumeFloats[i + 6]) / 3;
      const y = (volumeFloats[i + 1] + volumeFloats[i + 4] + volumeFloats[i + 7]) / 3;
      assert.ok(!(x > 0.5 && x < 1.5 && y > 0.5 && y < 1.5), "The shell leaves the opening clear");
    }
    assert.ok(volume.segments?.some(({ a }) => Math.abs(a[2] - 7.5) < 0.001), "The shell reaches the recorded top");
    const lowerEdges = volume.segments?.filter(({ a, b }) => a[2] === b[2] && (a[2] < 1 || (a[2] > 10 && a[2] < 11)));
    assert.deepEqual(lowerEdges, floor.segments, "The volume outlines the lower edge at floor level");
    // Every perimeter segment also belongs to a filled face that rises above it.
    for (const { a, b } of floor.segments!) {
      let filled = false;
      for (let i = 0; i < volumeFloats.length; i += 9) {
        if (a.every((coord, axis) => coord === volumeFloats[i + axis]) &&
            b.every((coord, axis) => coord === volumeFloats[i + 3 + axis]) &&
            volumeFloats[i + 8] > b[2]) {
          filled = true;
          break;
        }
      }
      assert.ok(filled, "A filled side face reaches the lower outline");
    }
    const creases = volume.segments?.filter(({ a, b }) => a[2] !== b[2]) ?? [];
    assert.ok(creases.some(({ a, b }) => a[0] === 0.5 && a[1] === 0.5 && b[0] === a[0] && b[1] === a[1] && Math.abs(b[2] - 7.5) < 0.001));
    assert.ok(!creases.some(({ a }) => a[0] === 0.5 && a[1] === -0.5), "No vertical line at a straight sample seam");
    assert.equal(source[0].triangles, footprint);
    assert.equal(source[1].triangles, rawBox);
  });

  it("highlights the recorded continuous field and hides other Open Volume overlays", () => {
    const layers = [
      layer({ id: "ov-qualifying", kind: "patch", total: 8 }),
      layer({ id: "ov-field", kind: "patch", total: 5 }),
      layer({ id: "ov-field-volume", kind: "volume", total: 5 }),
      layer({ id: "ov-pockets", kind: "patch", status: "excluded", total: 3 }),
      layer({ id: "ov-void", kind: "patch", total: 2 }),
    ];
    const presented = presentLayers(layers, "openVolume");
    assert.deepEqual(presented.map((item) => item.id), ["ov-field", "ov-field-volume"]);
    assert.equal(presented[0].label, "Continuous field");
    assert.equal(presented[0].color, GRAPHIC.colors.entry);
    assert.equal(presented[1].color, GRAPHIC.colors.surface);
  });

  it("shows Convergent routes in yellow and entries/destination as dots", () => {
    const layers = [
      layer({ id: "cv-routes", kind: "polyline", status: "verified", color: PALETTE.cyan, polylines: [[[0, 0, 0], [4, 0, 0]]] }),
      layer({ id: "cv-entries", kind: "point", points: [[0, 0, 0]] }),
      layer({ id: "cv-destination", kind: "point", points: [[4, 0, 0]] }),
      layer({ id: "cv-unsupported", kind: "segment", status: "excluded", segments: [{ a: [0, 0, 0], b: [1, 0, 0] }] }),
      layer({ id: "cv-potential", kind: "point", status: "potential", points: [[2, 2, 2]] }),
    ];
    const presented = presentLayers(layers, "convergent");
    assert.deepEqual(presented.map((item) => item.id), ["cv-routes", "cv-entries", "cv-destination"]);
    assert.equal(presented[0].color, GRAPHIC.colors.connection);
    assert.equal(presented[1].pointShape, "circle");
    assert.equal(presented[1].color, GRAPHIC.colors.entry);
    assert.equal(presented[2].pointShape, "circle");
    assert.ok((presented[2].pointScale ?? 1) > (presented[1].pointScale ?? 1));
  });

  it("keeps a focused component even when it is hidden in the default pair drawing", () => {
    const layers = [
      layer({ id: "ov-qualifying", kind: "patch", components: ["Sheltered Clearance Share"] }),
      layer({ id: "ov-void", kind: "patch", components: ["Open Void Share"] }),
    ];
    const presented = presentLayers(layers, "openVolume", { componentFocus: "Open Void Share" });
    assert.deepEqual(presented.map((item) => item.id), ["ov-void"]);
    assert.equal(presented[0].color, GRAPHIC.colors.surface);
    const volume = presentLayers([
      layer({ id: "ov-volume", kind: "volume", components: ["Clearance Volume"], total: 4 }),
      layer({ id: "ov-field", kind: "patch", components: ["Continuous Field"], total: 4 }),
    ], "openVolume", { componentFocus: "Clearance Volume" });
    assert.deepEqual(volume.map((item) => item.id), ["ov-volume"]);
    assert.equal(volume[0].color, GRAPHIC.colors.surface);
  });

  it("shows only the continuous field when that layer is selected", () => {
    const layers = [
      layer({ id: "ov-field", kind: "patch", total: 5, components: ["Continuous Field"] }),
      layer({ id: "ov-field-volume", kind: "volume", total: 5, components: ["Clearance Volume"] }),
      layer({ id: "ov-pockets", kind: "patch", status: "excluded", total: 3 }),
      layer({ id: "ov-void", kind: "patch", total: 2, components: ["Open Void Share"] }),
    ];
    const presented = presentLayers(layers, "openVolume", { componentFocus: "Continuous Field" });
    assert.deepEqual(presented.map((item) => item.id), ["ov-field"]);
  });

  it("returns a short empty-state note when nothing qualifies", () => {
    assert.equal(presentationEmptyNote("openVolume", []), "No continuous qualifying field.");
    assert.equal(presentationEmptyNote("openVolume", [layer({ id: "ov-qualifying", kind: "patch", total: 2 })]), null);
    assert.equal(presentationEmptyNote("sequential", []), "No verified upward route from the main entry.");
  });

  it("shows Sculptural folds, orientation surfaces, and sectional bars", () => {
    const layers = [
      layer({ id: "sc-folds", kind: "segment", segments: [{ a: [0, 0, 0], b: [1, 0, 1] }] }),
      layer({
        id: "sc-orientation",
        kind: "patch",
        total: 2,
        hideInternalEdges: true,
        triangles: Float32Array.from([
          0, 0, 0, 2, 0, 0, 2, 2, 0,
          0, 0, 0, 2, 2, 0, 0, 2, 0,
        ]),
      }),
      layer({
        id: "sc-bands",
        kind: "segment",
        segments: [{ a: [0, 0, 2], b: [10, 0, 2] }],
        dimensions: [{ a: [0, 0, 2], b: [10, 0, 2], text: "40 ft²" }],
      }),
      layer({ id: "sc-mirror", kind: "point", points: [[1, 1, 1]] }),
    ];
    const presented = presentLayers(layers, "sculptural");
    assert.deepEqual(presented.map((item) => item.id), ["sc-folds", "sc-orientation", "sc-bands"]);
    assert.equal(presented[0].color, GRAPHIC.colors.surface);
    assert.equal(presented[0].label, "Measured folds");
    assert.equal(presented[1].label, "Surface orientation variety");
    assert.equal(presented[1].hideInternalEdges, false);
    assert.equal(presented[1].segments, undefined);
    assert.equal(presented[2].label, "Sectional variation");
    assert.equal(presented[2].color, GRAPHIC.colors.connection);
  });

  it("keeps every analysis face until merge is requested", () => {
    const source = layer({
      id: "su-nonaxis",
      kind: "patch",
      total: 2,
      hideInternalEdges: true,
      triangles: Float32Array.from([
        0, 0, 0, 2, 0, 0, 2, 2, 0,
        0, 0, 0, 2, 2, 0, 0, 2, 0,
      ]),
      segments: [{ a: [0, 0, 0], b: [2, 0, 0] }],
    });
    const presented = presentLayers([source], "surreal");
    assert.equal(presented[0].hideInternalEdges, false);
    assert.equal(presented[0].segments, undefined);
  });

  it("merges adjacent faces into cluster outlines on any descriptor when asked", () => {
    const triangles = Float32Array.from([
      0, 0, 0, 2, 0, 0, 2, 2, 0,
      0, 0, 0, 2, 2, 0, 0, 2, 0,
    ]);
    const surreal = presentLayers([layer({ id: "su-nonaxis", kind: "patch", total: 2, triangles })], "surreal", { mergeFaces: true });
    const sculptural = presentLayers([layer({ id: "sc-orientation", kind: "patch", total: 2, triangles })], "sculptural", { mergeFaces: true });
    assert.equal(surreal[0].hideInternalEdges, true);
    assert.equal(surreal[0].segments?.length, 4);
    assert.equal(sculptural[0].hideInternalEdges, true);
    assert.equal(sculptural[0].segments?.length, 4);
  });

  it("draws luminous laterals from the floor edge at probe height by default", () => {
    const presented = presentLayers([
      layer({
        id: "lu-lit",
        kind: "patch",
        triangles: Float32Array.from([
          0, 0, 0, 20, 0, 0, 20, 20, 0,
          0, 0, 0, 20, 20, 0, 0, 20, 0,
        ]),
      }),
      layer({
        id: "lu-lateral",
        kind: "arrow",
        arrows: [{ a: [16, 10, 4], b: [10, 10, 4] }],
      }),
      layer({
        id: "lu-overhead",
        kind: "arrow",
        arrows: [{ a: [10, 10, 10], b: [10, 10, 4] }],
      }),
      layer({
        id: "lu-blocked",
        kind: "segment",
        components: ["Overhead Light Exposure", "Lateral Light Exposure"],
        segments: [{ a: [10, 10, 4], b: [12, 10, 4] }],
      }),
    ], "luminous");
    assert.deepEqual(presented.map((item) => item.id), ["lu-lit", "lu-lateral", "lu-overhead"]);
    const lateral = presented.find((item) => item.id === "lu-lateral");
    const overhead = presented.find((item) => item.id === "lu-overhead");
    assert.ok(lateral?.arrows?.[0]);
    assert.deepEqual(lateral.arrows[0].b, [10, 10, 4]);
    assert.ok(lateral.arrows[0].a[0] > 20, `outer end should sit past the floor edge, got ${lateral.arrows[0].a[0]}`);
    assert.equal(lateral.arrows[0].a[2], 4);
    assert.deepEqual(overhead?.arrows?.[0], { a: [10, 10, 10], b: [10, 10, 4] });
  });

  it("seats lateral and overhead arrows on each local plate when asked", () => {
    const layers = [
      layer({
        id: "lu-lit",
        kind: "patch",
        triangles: Float32Array.from([
          0, 0, 0, 20, 0, 0, 20, 20, 0,
          0, 0, 0, 20, 20, 0, 0, 20, 0,
        ]),
      }),
      layer({
        id: "lu-lateral",
        kind: "arrow",
        arrows: [{ a: [16, 10, 4], b: [10, 10, 4] }],
      }),
      layer({
        id: "lu-overhead",
        kind: "arrow",
        arrows: [{ a: [10, 10, 10], b: [10, 10, 4] }],
      }),
    ];
    const presented = presentLayers(layers, "luminous", { seatOnPlate: true });
    const lateral = presented.find((item) => item.id === "lu-lateral");
    const overhead = presented.find((item) => item.id === "lu-overhead");
    assert.ok(lateral?.arrows?.[0]);
    assert.ok(Math.abs(lateral.arrows[0].b[2] - 0.25) < 1e-6);
    assert.ok(Math.abs(lateral.arrows[0].a[2] - 0.25) < 1e-6);
    assert.ok(overhead?.arrows?.[0]);
    assert.ok(Math.abs(overhead.arrows[0].b[2] - 0.25) < 1e-6);
    assert.ok(overhead.arrows[0].a[2] > overhead.arrows[0].b[2]);
  });

  it("seats lower-level luminous arrows on their own plate, not only the top", () => {
    const presented = presentLayers([
      layer({
        id: "lu-lit",
        kind: "patch",
        triangles: Float32Array.from([
          0, 0, 0, 4, 0, 0, 4, 4, 0,
          0, 0, 20, 4, 0, 20, 4, 4, 20,
        ]),
      }),
      layer({
        id: "lu-lateral",
        kind: "arrow",
        arrows: [
          { a: [6, 2, 4], b: [2, 2, 4] },
          { a: [6, 2, 24], b: [2, 2, 24] },
        ],
      }),
    ], "luminous", { seatOnPlate: true });
    const arrows = presented.find((item) => item.id === "lu-lateral")?.arrows ?? [];
    assert.ok(Math.abs(arrows[0].b[2] - 0.25) < 1e-6);
    assert.ok(Math.abs(arrows[0].a[2] - 0.25) < 1e-6);
    assert.ok(Math.abs(arrows[1].b[2] - 20.25) < 1e-6);
    assert.ok(Math.abs(arrows[1].a[2] - 20.25) < 1e-6);
  });

  it("drops luminous arrows by the probe offset even without a recorded plate", () => {
    const presented = presentLayers([
      layer({
        id: "lu-overhead",
        kind: "arrow",
        arrows: [{ a: [0, 0, 10], b: [0, 0, 4] }],
      }),
      layer({
        id: "lu-lateral",
        kind: "arrow",
        arrows: [{ a: [6, 0, 4], b: [0, 0, 4] }],
      }),
    ], "luminous", { seatOnPlate: true });
    const overhead = presented.find((item) => item.id === "lu-overhead")?.arrows?.[0];
    const lateral = presented.find((item) => item.id === "lu-lateral")?.arrows?.[0];
    assert.ok(overhead);
    assert.ok(Math.abs(overhead.b[2] - 0.25) < 1e-6);
    assert.ok(Math.abs(overhead.a[2] - 6.25) < 1e-6);
    assert.ok(lateral);
    assert.ok(Math.abs(lateral.b[2] - 0.25) < 1e-6);
  });

  it("shows blocked light rays for the two light components when asked", () => {
    const layers = [
      layer({ id: "lu-lit", kind: "patch", components: ["Lit Region Share"] }),
      layer({ id: "lu-overhead", kind: "arrow", components: ["Overhead Light Exposure"], arrows: [{ a: [0, 0, 6], b: [0, 0, 4] }] }),
      layer({ id: "lu-lateral", kind: "arrow", components: ["Lateral Light Exposure"], arrows: [{ a: [6, 0, 4], b: [0, 0, 4] }] }),
      layer({
        id: "lu-blocked",
        kind: "segment",
        components: ["Overhead Light Exposure", "Lateral Light Exposure"],
        segments: [{ a: [0, 0, 4], b: [2, 0, 4] }],
      }),
    ];
    const hidden = presentLayers(layers, "luminous", { componentFocus: "Lateral Light Exposure" });
    assert.deepEqual(hidden.map((item) => item.id), ["lu-lateral"]);
    const shown = presentLayers(layers, "luminous", { showBlocked: true });
    assert.ok(shown.some((item) => item.id === "lu-blocked"));
    assert.equal(shown.find((item) => item.id === "lu-blocked")?.label, "Blocked light rays");
    const focused = presentLayers(layers, "luminous", { componentFocus: "Overhead Light Exposure", showBlocked: true });
    assert.deepEqual(focused.map((item) => item.id), ["lu-overhead", "lu-blocked"]);
  });

  it("shows only the cyan floor area and gold best point for Visually Connected", () => {
    const presented = presentLayers([
      layer({ id: "vc-clear", kind: "segment", segments: [{ a: [0, 0, 5.5], b: [8, 0, 5.5] }] }),
      layer({ id: "vc-strongest-area", kind: "patch", total: 1, triangles: new Float32Array([0,0,.03,1,0,.03,0,1,.03]) }),
      layer({ id: "vc-best-position", kind: "point", points: [[0,0,.12]] }),
      layer({ id: "vc-gathering-arrows", kind: "arrow", arrows: [{a:[8,0,5.5],b:[0,0,5.5]}] }),
    ], "visuallyConnected", { componentFocus: "Mean Clear Sightline", seatOnPlate: true });
    assert.deepEqual(presented.map(item=>item.id), ["vc-strongest-area", "vc-best-position", "vc-gathering-arrows"]);
    assert.equal(presented[0].color, "#1293C2");
    assert.equal(presented[1].color, "#D6AD4F");
    assert.equal(presented[2].color, "#D6AD4F");
    assert.deepEqual(presented[1].points, [[0,0,.12]]);
    assert.deepEqual(presented[2].arrows, [{a:[8,0,5.5],b:[0,0,5.5]}]);
  });

  it("fills adjacent viewing samples on each floor and draws only their perimeter", () => {
    const triangles = Float32Array.from([squarePatch([0, 0, 0], 1), squarePatch([1, 0, 0], 1), squarePatch([0, 0, 10], 1)].flat());
    const original = triangles.slice();
    const source = layer({ id: "vc-strongest-area", kind: "patch", triangles, shown: 3, total: 3 });
    for (const mergeFaces of [false, true]) {
      const [region] = presentLayers([source], "visuallyConnected", { mergeFaces });
      assert.equal(region.color, PALETTE.cyan);
      assert.equal(region.opacity, GRAPHIC.fill.primary);
      assert.ok(region.segments?.length);
      assert.ok(region.segments.every(({ a, b }) => a[2] === b[2]));
      assert.ok(region.segments.some(({ a }) => a[2] > 10));
      assert.ok(!region.segments.some(({ a, b }) => a[2] < 1 && a[0] === 0.5 && b[0] === 0.5), "No seam between neighbors");
      const [overlay] = projectLayers([region], ([x, y]) => [x, y], null, { patchLimit: 1, showEdges: false });
      assert.equal(overlay.polygons.length, region.triangles!.length / 9, "Board projection retains the complete fill");
      assert.equal(overlay.lines.length, 0);
      assert.equal(overlay.perimeterOnly, true);
    }
    assert.deepEqual(source.triangles, original);
  });

  it("draws Centralized clear volume as #71BEDA", () => {
    const presented = presentLayers([
      layer({ id: "ce-inner", kind: "patch", total: 2 }),
      layer({ id: "ce-inner-clear", kind: "volume", total: 1, color: PALETTE.paleAqua }),
      layer({ id: "ce-center", kind: "arrow", arrows: [{ a: [0, 0, 0], b: [1, 0, 0] }] }),
    ], "centralized");
    assert.deepEqual(presented.map((item) => item.id), ["ce-inner", "ce-inner-clear", "ce-center"]);
    assert.equal(presented[1].color, "#71BEDA");
    assert.equal(presented[1].label, "Central clear volume");
  });

  it("clips Monumental clear volume columns to the massing height", () => {
    const presented = presentLayers([
      layer({ id: "mo-height", kind: "arrow", arrows: [{ a: [0, 0, 0], b: [0, 0, 10] }] }),
      layer({
        id: "mo-volume",
        kind: "volume",
        total: 1,
        triangles: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 20, 0, 0, 0, 1, 1, 20, 0, 1, 20]),
      }),
      layer({ id: "mo-level", kind: "patch", total: 1 }),
    ], "monumental");
    const zs = [...(presented.find((item) => item.id === "mo-volume")?.triangles ?? [])].filter((_, index) => index % 3 === 2);
    assert.ok(zs.length > 0);
    assert.ok(zs.every((z) => z <= 10 + 1e-6));
  });

  it("draws Monumental floor plane in light blue and clear volume in cyan", () => {
    const presented = presentLayers([
      layer({ id: "mo-volume", kind: "volume", total: 1, color: PALETTE.lightBlue }),
      layer({ id: "mo-level", kind: "patch", total: 1, color: PALETTE.gray }),
      layer({ id: "mo-height", kind: "arrow", arrows: [{ a: [0, 0, 0], b: [0, 0, 10] }] }),
    ], "monumental");
    assert.equal(presented.find((item) => item.id === "mo-volume")?.color, GRAPHIC.colors.surface);
    assert.equal(presented.find((item) => item.id === "mo-level")?.color, "#71BEDA");
  });

  it("shows Sequential ascent as one verified route with numbered stages", () => {
    const layers = [
      layer({ id: "sq-layers", kind: "patch", total: 4 }),
      layer({ id: "sq-order", kind: "arrow", arrows: [{ a: [0, 0, 0], b: [0, 0, 8] }] }),
      layer({ id: "sq-path", kind: "polyline", polylines: [[[0, 0, 0], [4, 0, 8]]] }),
      layer({ id: "sq-arrows", kind: "arrow", arrows: [{ a: [0, 0, 0], b: [4, 0, 8] }] }),
      layer({ id: "sq-stages", kind: "point", points: [[0, 0, 0], [4, 0, 8]], pointLabels: ["1 Entry", "2 Arrival"] }),
      layer({ id: "sq-metrics", kind: "segment", dimensions: [{ a: [0, 0, 0], b: [0, 0, 8], text: "8.0 ft" }] }),
    ];
    const presented = presentLayers(layers, "sequential");
    assert.deepEqual(presented.map((item) => item.id), ["sq-path", "sq-arrows", "sq-stages", "sq-metrics"]);
    assert.equal(presented[0].color, GRAPHIC.colors.connection);
    assert.equal(presented[2].color, GRAPHIC.colors.surface);
    assert.deepEqual(presented[2].pointLabels, ["1 Entry", "2 Arrival"]);
  });
});
