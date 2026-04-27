/**
 * 视觉效果模块：负责背景粒子动画和涟漪点击反馈，隔离纯视觉副作用逻辑。
 */
import { onBeforeUnmount, type Ref } from "vue";

interface UseVisualEffectsOptions {
  canvasRef: Ref<HTMLCanvasElement | null>;
  audioLevel: Ref<number>;
}

export function useVisualEffects({ canvasRef, audioLevel }: UseVisualEffectsOptions) {
  let particlesRaf = 0;

  function setupParticles() {
    const canvas = canvasRef.value;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const points: Array<{ x: number; y: number; vx: number; vy: number; r: number; hue: number; a: number }> = [];
    for (let i = 0; i < 80; i += 1) {
      points.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        r: 1 + Math.random() * 2,
        hue: 200 + Math.random() * 120,
        a: 0.16 + Math.random() * 0.2,
      });
    }

    const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const mouseHandler = (event: MouseEvent) => {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
    };
    window.addEventListener("mousemove", mouseHandler);

    const tick = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const pulse = 1 + audioLevel.value * 1.6;

      for (const point of points) {
        point.x += point.vx;
        point.y += point.vy;

        if (point.x < -30) point.x = window.innerWidth + 30;
        if (point.x > window.innerWidth + 30) point.x = -30;
        if (point.y < -30) point.y = window.innerHeight + 30;
        if (point.y > window.innerHeight + 30) point.y = -30;

        const dx = point.x - mouse.x;
        const dy = point.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const push = Math.max(0, 140 - dist) / 140;

        point.x += dx * 0.011 * push;
        point.y += dy * 0.011 * push;

        ctx.beginPath();
        ctx.arc(point.x, point.y, point.r * pulse, 0, Math.PI * 2);

        const light = Math.min(82, 58 + audioLevel.value * 35);
        ctx.fillStyle = `hsla(${point.hue},72%,${light}%,${point.a})`;
        ctx.fill();
      }

      particlesRaf = requestAnimationFrame(tick);
    };

    tick();

    onBeforeUnmount(() => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", mouseHandler);
      cancelAnimationFrame(particlesRaf);
    });
  }

  function setupRipple() {
    const handler = (event: PointerEvent) => {
      const target = (event.target as HTMLElement | null)?.closest(
        ".ripple-target, .btn, .track-item, .search-mini-item",
      ) as HTMLElement | null;
      if (!target) return;

      const rect = target.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const max = Math.max(rect.width, rect.height);

      const outer = document.createElement("span");
      outer.className = "ripple-circle";
      outer.style.left = `${x}px`;
      outer.style.top = `${y}px`;
      outer.style.width = `${max * 2}px`;
      outer.style.height = `${max * 2}px`;

      const inner = document.createElement("span");
      inner.className = "ripple-circle-inner";
      inner.style.left = `${x}px`;
      inner.style.top = `${y}px`;
      inner.style.width = `${max * 1.4}px`;
      inner.style.height = `${max * 1.4}px`;

      target.appendChild(outer);
      target.appendChild(inner);

      setTimeout(() => outer.remove(), 800);
      setTimeout(() => inner.remove(), 800);
    };

    document.addEventListener("pointerdown", handler);
    onBeforeUnmount(() => {
      document.removeEventListener("pointerdown", handler);
    });
  }

  return {
    setupParticles,
    setupRipple,
  };
}
