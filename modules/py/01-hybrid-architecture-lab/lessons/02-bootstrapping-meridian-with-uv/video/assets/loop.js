/**
 * The two pictures that carry this film: a stopwatch, and the event loop as a hand that goes round.
 * Both are drawn once here, so that every scene shows the same thing.
 */
{
  const rad = (deg) => ((deg - 90) * Math.PI) / 180;
  const point = (r, deg) => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))];
  window.clock = {
    /** A stopwatch around 0,0 with radius 300. One turn is 3 seconds. The hand is #<id>-hand, the red arc #<id>-arc */
    face(id, small = false) {
      const ink = "#1d1d1f", ground = "#fff";
      const ticks = Array.from({ length: 30 }, (_, n) => { const big = n % 10 === 0; const [x1, y1] = point(big ? 226 : 246, n * 12), [x2, y2] = point(268, n * 12); return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${ink}" stroke-width="${big ? 14 : 6}" stroke-linecap="round"/>`; }).join("");
      const numbers = small ? "" : [[0, "0"], [120, "1"], [240, "2"]].map(([deg, text]) => { const [x, y] = point(176, deg); return `<text x="${x}" y="${y + 24}" text-anchor="middle" font-size="68" font-weight="700" fill="${ink}">${text}</text>`; }).join("");
      return `<rect x="-34" y="-392" width="68" height="70" rx="14" fill="${ink}"/><rect x="-62" y="-412" width="124" height="44" rx="18" fill="${ink}"/><circle r="318" fill="${ink}"/><circle r="290" fill="${ground}"/><path id="${id}-arc" d="M0 -284A284 284 0 1 1 -0.1 -284" pathLength="1000" stroke-dasharray="1000" stroke-dashoffset="1000" fill="none" stroke="#e5484d" stroke-width="22"/>${ticks}${numbers}<g id="${id}-hand"><path d="M0 44V-236" stroke="#e5484d" stroke-width="14" stroke-linecap="round"/></g><circle r="24" fill="#e5484d"/>`;
    },
    /** Runs the watch in real time: `seconds` on the dial take `seconds` in the film */
    run(tl, id, at, seconds, from = 0) {
      const p = { s: from };
      const put = () => { document.getElementById(id + "-hand").setAttribute("transform", `rotate(${p.s * 120})`); document.getElementById(id + "-arc").setAttribute("stroke-dashoffset", 1000 - (p.s / 3) * 1000); };
      put();
      tl.fromTo(p, { s: from }, { s: from + seconds, duration: seconds, ease: "none", onUpdate: put, immediateRender: false }, at);
    },
  };

  window.ring = {
    R: 330,
    point,
    /** Six requests on a circle around 0,0. Slot 0 is at the top. Ids: <id>-n<i>, <id>-p<i> (its progress), <id>-hand */
    draw(id, names = []) {
      const nodes = Array.from({ length: 6 }, (_, i) => {
        const [x, y] = point(330, i * 60);
        return `<circle cx="${x}" cy="${y}" r="92" fill="#141416"/><g id="${id}-n${i}" transform="translate(${x} ${y})"><circle r="92" fill="#29292d" stroke="#55555b" stroke-width="8"/><circle id="${id}-p${i}" r="92" fill="none" stroke="#2fb4ec" stroke-width="16" pathLength="1000" stroke-dasharray="1000" stroke-dashoffset="1000" transform="rotate(-90)"/><text y="17" text-anchor="middle" font-size="50" font-weight="650" letter-spacing="-1.5" fill="#f5f5f7">${names[i] || ""}</text></g>`;
      }).join("");
      return `<circle r="330" fill="none" stroke="#3b3b41" stroke-width="10"/><g id="${id}-hand"><path d="M0 0V-212" stroke="#2fb4ec" stroke-width="26" stroke-linecap="round"/><path d="M-34 -186L0 -226L34 -186" fill="none" stroke="#2fb4ec" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/></g><circle r="46" fill="#2fb4ec"/>${nodes}`;
    },
    /** Turns the hand by steps of one request. Each stop gives that request a bit more progress. Returns the time after the last step */
    turn(tl, id, state, at, steps, pace, skip = []) {
      for (let s = 0; s < steps; s++) {
        const next = state.at + 1, slot = next % 6;
        tl.to(`#${id}-hand`, { rotation: next * 60, svgOrigin: "0 0", duration: pace * 0.55, ease: "power3.inOut" }, at + s * pace);
        if (!skip.includes(slot)) {
          state.done[slot] = (state.done[slot] || 0) + 1;
          tl.to(`#${id}-p${slot}`, { attr: { "stroke-dashoffset": 1000 - Math.min(1000, state.done[slot] * state.bit) }, duration: pace * 0.4, ease: "none" }, at + (s + 0.55) * pace);
        }
        state.at = next;
      }
      return at + steps * pace;
    },
  };
}
