// Frame timing: overall, the busiest wave, and while the court turns.
export class Perf {
  constructor(max = 36000) { this.max = max; this.stutter = 0; this.all = []; this.busy = []; this.turn = []; this.peak = 0; this.slow = 0; }
  add(ms, cats, turning) {
    if (ms > 1000) return;
    if (ms > 33.4) this.stutter++;
    this.all.push(ms); if (this.all.length > this.max) this.all.shift();
    if (cats > this.peak) this.peak = cats;
    if (cats >= Math.max(6, this.peak * 0.75)) this.busy.push(ms); if (turning) this.turn.push(ms);
  }
  static sum(l) {
    if (!l.length) return 'no samples';
    const s = [...l].sort((a, b) => b - a), avg = l.reduce((a, b) => a + b, 0) / l.length, low = s.slice(0, Math.max(1, Math.ceil(l.length / 100))).reduce((a, b, _, k) => a + b / k.length, 0);
    return `${(1000 / avg).toFixed(1)} fps, 1% low ${(1000 / low).toFixed(1)}, >20ms ${l.filter(x => x > 20).length}, >33ms ${l.filter(x => x > 33).length}, n=${l.length}`;
  }
  // The small player-facing overlay (?stats=1).
  brief(view) {
    const l = this.all, i = view.renderer.info.render, m = performance.memory, last = l.slice(-30); if (!l.length) return 'measuring';
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length, low = [...l].sort((a, b) => b - a).slice(0, Math.ceil(l.length / 100));
    return `FPS ${(1000 / avg(last)).toFixed(0)} avg ${(1000 / avg(l)).toFixed(0)} low ${(1000 / avg(low)).toFixed(0)}\n>33ms ${this.stutter} draws ${i.calls}\ntris ${(i.triangles / 1000).toFixed(0)}k${m ? ` heap ${(m.usedJSHeapSize / 1048576).toFixed(0)} MB` : ''}`;
  }
  report(view) {
    const i = view.renderer.info;
    return `all   ${Perf.sum(this.all)}\nbusy  ${Perf.sum(this.busy)} (peak ${this.peak} cats)\nturn  ${Perf.sum(this.turn)}\ndraws ${i.render.calls}, tris ${i.render.triangles}, geos ${i.memory.geometries}, tex ${i.memory.textures}\nabout ${view.memory().toFixed(0)} MB GPU textures and buffers, ratio ${view.ratio}`;
  }
}
