export function createLouverMotion(host, { reducedMotion = false } = {}) {
  const louvers = [...(host?.querySelectorAll('.blind-layer i') ?? [])];
  const states = louvers.map(() => ({ position: 0, velocity: 0 }));
  let frame = 0;
  let destroyed = false;
  let motionDisabled = Boolean(reducedMotion);

  function render() {
    frame = 0;
    if (destroyed || motionDisabled) return;

    let moving = false;
    states.forEach((state, index) => {
      const previous = states[index - 1]?.position ?? 0;
      const next = states[index + 1]?.position ?? 0;
      const neighborForce = ((previous + next) * 0.5 - state.position) * 0.22;
      state.velocity = (state.velocity + neighborForce - state.position * 0.12) * 0.65;
      state.position += state.velocity;
      if (Math.abs(state.position) > 0.02 || Math.abs(state.velocity) > 0.02) moving = true;
      louvers[index].style.setProperty('--louver-x', `${state.position.toFixed(3)}px`);
    });

    if (moving) frame = requestAnimationFrame(render);
  }

  function pulse(kind = 'mode') {
    if (destroyed || motionDisabled || !states.length) return;
    const direction = kind === 'error' ? -1 : 1;
    const strength = kind === 'success' ? 4.6 : 2.8;
    const center = (states.length - 1) / 2;

    states.forEach((state, index) => {
      const falloff = 1 - Math.abs(index - center) / Math.max(center + 1, 1);
      state.velocity += direction * strength * Math.max(0.35, falloff);
    });

    if (!frame) frame = requestAnimationFrame(render);
  }

  function setReducedMotion(nextValue) {
    motionDisabled = Boolean(nextValue);
    if (!motionDisabled) return;
    cancelAnimationFrame(frame);
    frame = 0;
    states.forEach((state) => {
      state.position = 0;
      state.velocity = 0;
    });
    louvers.forEach((louver) => louver.style.removeProperty('--louver-x'));
  }

  function destroy() {
    destroyed = true;
    cancelAnimationFrame(frame);
    frame = 0;
    louvers.forEach((louver) => louver.style.removeProperty('--louver-x'));
  }

  return { pulse, setReducedMotion, destroy };
}
