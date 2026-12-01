import type { HybridRule } from './analyzeHybrid';

type Point = [number, number, number];
const accent = '#8ecfe5';
const brass = ['#d6b667', '#a68a48', '#806936'];
const stone = ['#eee9da', '#bcb9af', '#898a84'];

/** Isometric schematics explain what is measured in the saved form. */
export function hybridRuleDiagram(rule: HybridRule, x: number, y: number) {
  const ns = 'http://www.w3.org/2000/svg';
  const diagram = document.createElementNS(ns, 'svg');
  diagram.setAttribute('x', String(x));
  diagram.setAttribute('y', String(y));
  diagram.setAttribute('width', '78');
  diagram.setAttribute('height', '70');
  diagram.setAttribute('viewBox', '0 0 88 78');
  const title = document.createElementNS(ns, 'title');
  title.textContent = rule.label + ' — schematic';
  diagram.append(title);
  function points(vertices: Point[]) {
    return vertices.map(([a,b,h]) => (44 + (a-b)*4.5) + ',' + (42 + (a+b)*1.8 - h*4.6)).join(' ');
  }
  function face(vertices: Point[], color: string) {
    const shape = document.createElementNS(ns, 'polygon');
    shape.setAttribute('points', points(vertices));
    shape.setAttribute('fill', color);
    diagram.append(shape);
  }
  function trace(vertices: Point[]) {
    const path = document.createElementNS(ns, 'polyline');
    path.setAttribute('points', points(vertices));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', accent);
    path.setAttribute('stroke-width', '1.7');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    diagram.append(path);
  }
  function block(a: number,b: number,z: number,w: number,d: number,h: number,paint = brass) {
    const r = a+w, f = b+d, t = z+h;
    face([[r,b,z],[r,f,z],[r,f,t],[r,b,t]],paint[2]);
    face([[a,f,z],[r,f,z],[r,f,t],[a,f,t]],paint[1]);
    face([[a,b,t],[r,b,t],[r,f,t],[a,f,t]],paint[0]);
  }
  function ring() {
    block(0,0,0,8,2,1.3); block(0,2,0,2,4,1.3);
    block(6,2,0,2,4,1.3); block(0,6,0,8,2,1.3);
    trace([[2,2,1.35],[6,2,1.35],[6,6,1.35],[2,6,1.35],[2,2,1.35]]);
  }
  switch (rule.label) {
    case 'Plan length / width':
      block(0,1,0,8,4,1.3);
      trace([[0,6,1],[8,6,1],[8,6,1.7]]);
      trace([[9,1,1],[9,5,1]]);
      break;
    case 'Vertical extent (ft)':
      block(1,1,0,6,5,6.5,stone);
      trace([[7.5,6,0],[9,6,0],[9,6,6.5],[7.5,6,6.5]]);
      break;
    case 'Occupied levels':
    case 'Connected level links': {
      const count = rule.label === 'Occupied levels' ? Math.max(1, Math.min(5, Math.round(rule.value))) : 3;
      for (let i = 0; i < count; i++) block(0,1,i*1.8,7,5,.45,i === count-1 ? brass : stone);
      if (rule.label === 'Connected level links') trace([[6,6,.45],[6,6,2.25],[3,6,2.25],[3,6,4.05]]);
      break;
    }
    case 'Inclined surface rise (ft)':
      face([[0,1,0],[8,1,4],[8,6,4],[0,6,0]],brass[0]);
      face([[0,6,0],[8,6,4],[8,6,0]],brass[1]);
      trace([[8.5,6,0],[9.5,6,0],[9.5,6,4],[8.5,6,4]]);
      break;
    case 'Interior opening (ft²)':
    case 'Interior voids':
      ring(); break;
    case 'Walkable route (ft)':
    case 'Connected circulation share':
      block(0,0,0,7,2.5,1,stone); block(4.5,2.5,0,2.5,5,1); block(0,5,0,4.5,2.5,1,stone);
      trace([[1,1.25,1.1],[5.75,1.25,1.1],[5.75,6.25,1.1],[1,6.25,1.1]]);
      break;
    case 'Floor-width transitions':
      block(0,0,0,3,6,.8); block(3,2,0,2,2,.8,stone); block(5,0,0,3,6,.8);
      trace([[1,3,.85],[7,3,.85]]); break;
    case 'Projecting perimeter branches':
      block(2,2,0,4,4,2.3,stone); block(0,3,0,2,1.5,1); block(6,3,0,2,1.5,1); block(3,6,0,1.5,2,1);
      trace([[3.75,5,2.4],[3.75,8,1.1]]); break;
    case 'Sheltered floor regions':
      block(0,1,0,7,6,.5); block(0,1,.5,.6,6,4,stone); block(0,1,4.5,7,6,.55,stone);
      trace([[6.8,6,.55],[2,6,.55],[2,3,.55]]); break;
    case 'Gathering focus share':
      block(0,0,0,8,8,.6,stone); block(3,3,.6,2,2,.5);
      trace([[0,4,.7],[3,4,1.2]]); trace([[7,6,.7],[5,4,1.2]]); trace([[4,.5,.7],[4,3,1.2]]); break;
    case 'Open area (ft²)':
    case 'Horizontal surface (ft²)':
      block(0,0,0,8,6,.7,stone); block(1,1,.7,6,4,.1);
      trace([[1,1,.9],[7,1,.9],[7,5,.9],[1,5,.9],[1,1,.9]]); break;
    default: {
      // A newly imported criterion can still be shown as a measured value against its target.
      const span = Math.max(rule.min, rule.max ?? 0, rule.value, 1);
      block(0,0,0,8,3,.5,stone);
      block(0,0,.5,8*Math.max(0,rule.value)/span,3,.6);
      const target = 8*rule.min/span;
      trace([[target,-.5,1.2],[target,3.5,1.2]]);
    }
  }
  return diagram;
}
