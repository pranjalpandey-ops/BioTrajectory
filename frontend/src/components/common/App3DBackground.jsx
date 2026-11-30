import React, { useEffect, useRef, useState } from 'react';

/**
 * Ribbon3DCanvas
 * Renders the high-end 3D iridescent helical ribbon wave with segmented/ribbed slabs
 * for the luminous white theme, providing the fluid organic motion seen in modern SaaS platforms.
 */
function Ribbon3DCanvas({ prefersReducedMotion }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId;
    let width = 0;
    let height = 0;

    const handleResize = () => {
      if (!canvas || !canvas.parentElement) return;
      const parent = canvas.parentElement;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const measuredWidth = parent.clientWidth || parent.offsetWidth || window.innerWidth;
      const measuredHeight = parent.clientHeight || parent.offsetHeight || window.innerHeight;

      if (measuredWidth <= 0 || measuredHeight <= 0) return;

      width = measuredWidth;
      height = measuredHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();

    // Listen for window resize
    window.addEventListener('resize', handleResize);

    // Observe parent container size changes (e.g. sidebar collapse / page transitions)
    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      resizeObserver = new ResizeObserver(() => {
        handleResize();
      });
      resizeObserver.observe(canvas.parentElement);
    }

    // Observe theme class changes on <html> to re-measure immediately when switching to white theme
    let themeObserver = null;
    if (typeof MutationObserver !== 'undefined') {
      themeObserver = new MutationObserver(() => {
        handleResize();
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class']
      });
    }

    const NUM_RIBS = 56;
    let time = 0;

    const render = () => {
      time += prefersReducedMotion ? 0 : 0.0055;
      ctx.clearRect(0, 0, width, height);

      if (width <= 0 || height <= 0) {
        handleResize();
      }

      // Only render on desktop / tablet where horizontal breathing room exists
      if (width < 640) {
        if (!prefersReducedMotion) {
          animationFrameId = requestAnimationFrame(render);
        }
        return;
      }

      // Anchor in upper-right quadrant
      const anchorX = width * 0.82;
      const slices = [];

      for (let i = 0; i < NUM_RIBS; i++) {
        const u = i / (NUM_RIBS - 1); // 0 (top) to 1 (bottom)

        // Helical 3D curve with gentle undulating sine-wave
        const curveAngle = u * Math.PI * 2.2 + Math.sin(time * 0.5) * 0.3;
        const radiusX = 145 + Math.sin(u * Math.PI + time * 0.4) * 35;
        const radiusZ = 125 + Math.cos(u * Math.PI * 1.6 + time * 0.5) * 35;

        // Position coordinates
        const x3d = anchorX + Math.sin(curveAngle) * radiusX + (u - 0.5) * 75;
        const y3d = -70 + u * (height * 0.98) + Math.sin(u * Math.PI * 1.7 + time * 0.75) * 45;
        const z3d = Math.cos(curveAngle) * radiusZ + 200;

        // Perspective scaling
        const focalLength = 500;
        const perspective = focalLength / (focalLength + z3d);

        // Rotation & twist angle
        const twistAngle = u * Math.PI * 3.4 + time * 0.65;

        slices.push({
          u,
          x: x3d,
          y: y3d,
          z: z3d,
          scale: perspective,
          twist: twistAngle
        });
      }

      // Sort back-to-front (painter's algorithm)
      slices.sort((a, b) => b.z - a.z);

      // Render each ribbed plate
      for (const slice of slices) {
        const { u, x, y, scale, twist } = slice;

        const slabWidth = (145 + Math.sin(u * Math.PI) * 25) * scale;
        const slabHeight = 22 * scale;
        const cornerRadius = 6 * scale;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(twist * 0.42);

        // Soft ambient shadow between overlapping ribbed slices
        ctx.shadowColor = 'rgba(15, 23, 42, 0.07)';
        ctx.shadowBlur = 12 * scale;
        ctx.shadowOffsetY = 5 * scale;

        // Iridescent gradient (Cyan -> Sky Blue -> Lavender -> Pinkish Violet)
        const grad = ctx.createLinearGradient(-slabWidth / 2, 0, slabWidth / 2, 0);
        const hueShift = Math.sin(u * Math.PI + time * 0.4) * 18;

        grad.addColorStop(0, `hsla(${196 + hueShift}, 92%, 67%, 0.92)`);
        grad.addColorStop(0.35, `hsla(${214 + hueShift}, 92%, 72%, 0.94)`);
        grad.addColorStop(0.7, `hsla(${248 + hueShift}, 86%, 74%, 0.92)`);
        grad.addColorStop(1, `hsla(${278 + hueShift}, 88%, 76%, 0.88)`);

        ctx.fillStyle = grad;

        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(-slabWidth / 2, -slabHeight / 2, slabWidth, slabHeight, cornerRadius);
        } else {
          ctx.rect(-slabWidth / 2, -slabHeight / 2, slabWidth, slabHeight);
        }
        ctx.fill();

        // Clear shadow for crisp specular highlight
        ctx.shadowColor = 'transparent';

        // Specular top edge highlight
        ctx.lineWidth = 1.5 * scale;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(-slabWidth / 2 + 1, -slabHeight / 2 + 1, slabWidth - 2, slabHeight * 0.45, cornerRadius);
        } else {
          ctx.rect(-slabWidth / 2 + 1, -slabHeight / 2 + 1, slabWidth - 2, slabHeight * 0.45);
        }
        ctx.stroke();

        // Subtle dark rim for physical definition
        ctx.lineWidth = 0.8 * scale;
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.1)';
        ctx.stroke();

        ctx.restore();
      }

      if (!prefersReducedMotion) {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (themeObserver) {
        themeObserver.disconnect();
      }
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none select-none z-0"
    />
  );
}

/**
 * App3DBackground
 * Universal 3D atmospheric depth background for BioTrajectory.
 * Light theme: Pure luminous white background with radiant ambient glow & 3D twisting helical ribbon.
 * Dark theme: Deep roasted brown & cyan double-helix telemetry.
 */
export default function App3DBackground({
  variant = 'default',
  showVideo = true,
  fixed = false,
  className = ''
}) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);
    const motionHandler = (e) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener('change', motionHandler);

    return () => {
      mediaQuery.removeEventListener('change', motionHandler);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`${fixed ? 'fixed' : 'absolute'} inset-0 z-0 overflow-hidden pointer-events-none select-none ${className}`}
    >
      {/* ======================================================== */}
      {/* 1. LIGHT THEME: Luminous White + 3D Iridescent Helical Ribbon */}
      {/* ======================================================== */}
      <div className="absolute inset-0 block dark:hidden bg-[#FFFFFF]">
        {/* Ambient Radial Lighting Glows */}
        <div className="absolute -top-[10%] right-[5%] w-[680px] h-[680px] rounded-full bg-gradient-to-br from-cyan-300/18 via-sky-400/12 to-indigo-400/10 blur-[110px] pointer-events-none" />
        <div className="absolute top-[35%] right-[0%] w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-purple-400/12 via-violet-300/10 to-transparent blur-[100px] pointer-events-none" />
        <div className="absolute top-[60%] left-[5%] w-[550px] h-[550px] rounded-full bg-gradient-to-tr from-blue-300/10 via-cyan-200/12 to-transparent blur-[120px] pointer-events-none" />

        {/* Subtle high-tech perspective grid overlay */}
        <div
          className="absolute inset-0 opacity-[0.035] pointer-events-none"
          style={{
            backgroundImage: `radial-gradient(rgba(15, 23, 42, 0.4) 1px, transparent 1px)`,
            backgroundSize: '32px 32px'
          }}
        />

        {/* Animated 3D Helical Ribbon Wave */}
        <Ribbon3DCanvas prefersReducedMotion={prefersReducedMotion} />
      </div>

      {/* ======================================================== */}
      {/* 2. DARK THEME: Deep Roasted Brown + DNA Double Helix     */}
      {/* ======================================================== */}
      {showVideo && (
        <div className="absolute inset-0 hidden dark:block bg-[#1F150E]">
          {prefersReducedMotion ? (
            <img
              src="/videos/dna_dashboard_bg_still.jpg"
              alt=""
              className="w-full h-full object-cover object-center opacity-45 mix-blend-screen transition-opacity duration-700"
            />
          ) : (
            <video
              autoPlay
              loop
              muted
              playsInline
              poster="/videos/dna_dashboard_bg_still.jpg"
              className="w-full h-full object-cover object-center opacity-45 mix-blend-screen transition-opacity duration-700"
            >
              <source src="/videos/dna_dashboard_bg.mp4" type="video/mp4" />
            </video>
          )}

          <div className="absolute inset-0 bg-[#1F150E]/45" />
          <div className="absolute inset-0 z-1 bg-radial-gradient from-transparent via-transparent to-[#1F150E]/80" />
        </div>
      )}
    </div>
  );
}
