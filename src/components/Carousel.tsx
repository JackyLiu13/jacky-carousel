import React, { useEffect, useMemo, useRef, useState } from 'react';
import Card from './Card.tsx';
import { execs } from '../data/execs.ts';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (from, to, t) => from + (to - from) * t;

const Carousel = () => {
  // Carousel geometry
  const radius = 520; // pixels from center to cards
  const VISIBLE_CAP = 7; // target number of on-screen cards
  const OVERSCAN = 1; // render a buffer on each side to avoid popping
  const CARD_HEIGHT = 400; // matches .card-container height in Card.css
  const CARD_SCALE = 0.55; // keep in sync with transform scale
  const CARD_HALF = (CARD_HEIGHT * CARD_SCALE) / 2;
  const TOP_PADDING = 8; // small breathing room to avoid clipping
  const effectiveRadius = radius - CARD_HALF - TOP_PADDING;
  const VISIBLE_ARC_FRACTION = 0.4; // show top 40% of the full circle height
  const downwardOffset = Math.max(0, effectiveRadius * (1 - 2 * VISIBLE_ARC_FRACTION));
  const HEADROOM_TOP = 28; // extra pixels so top edges never clip
  // Ensure the container is tall enough to include the top-most card apex.
  // y_top(0deg) = containerHeight + downwardOffset - effectiveRadius - CARD_HALF
  // Set to HEADROOM_TOP to avoid clipping.
  const containerHeight = Math.max(0, effectiveRadius + CARD_HALF - downwardOffset + HEADROOM_TOP);

  // Rotation/dynamics
  const [rotationDeg, setRotationDeg] = useState(0);
  const rotationDegRef = useRef(0);
  const speedDegPerSecRef = useRef(10); // base slow rotation
  const targetSpeedDegPerSecRef = useRef(10);
  const lastTimeRef = useRef(performance.now());
  const rafRef = useRef(null);

  // Mouse-based speed modulation
  const modeRef = useRef('idle');
  const containerRef = useRef(null);
  const itemCount = execs.length;
  const stepDeg = 360 / itemCount;
  const FRONT_ANGLE_DEG = 0; // apex at 0deg

  useEffect(() => {
    const animate = (now: number) => {
      const dtSec = (now - lastTimeRef.current) / 1000;
      lastTimeRef.current = now;

      // Smooth speed towards target
      speedDegPerSecRef.current = lerp(
        speedDegPerSecRef.current,
        targetSpeedDegPerSecRef.current,
        0.18
      );

      // If we are seeking a target center, adapt speed as we approach
      if (modeRef.current === 'seeking' && targetRotationRef.current !== null) {
        let remaining = ((targetRotationRef.current - rotationDegRef.current + 180) % 360) - 180;
        const direction = remaining >= 0 ? 1 : -1;
        remaining = Math.abs(remaining);
        const maxSpin = 220; // deg/s
        const minSpin = 20;  // deg/s to avoid stalling
        const k = 6; // proportional gain
        const desired = direction * Math.min(maxSpin, Math.max(minSpin, remaining * k));
        targetSpeedDegPerSecRef.current = desired;
        const snapThreshold = 1.5; // deg (slightly larger to ensure snapping on fast systems)
        if (remaining <= snapThreshold) {
          rotationDegRef.current = targetRotationRef.current;
          setRotationDeg(rotationDegRef.current);
          speedDegPerSecRef.current = 0;
          targetSpeedDegPerSecRef.current = 0;
          modeRef.current = 'stopped';
          setFocusedFlipped(true);
          rafRef.current = requestAnimationFrame(animate);
          return;
        }
      }

      const newRotation = rotationDegRef.current + speedDegPerSecRef.current * dtSec;
      // Normalize to keep numbers bounded
      const normalized = ((newRotation % 360) + 360) % 360 + Math.floor(newRotation / 360) * 360;
      rotationDegRef.current = normalized;
      setRotationDeg(rotationDegRef.current);
      rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Programmatic centering & flipping
  const [focusedIndex, setFocusedIndex] = useState(null);
  const [focusedFlipped, setFocusedFlipped] = useState(false);
  const targetRotationRef = useRef(null);
  const selectedIndexRef = useRef(null);

  const centerAndFlip = (index: number) => {
    // Enter seeking mode so RAF performs arrival detection and snapping
    modeRef.current = 'seeking';
    const baseSpeed = 10;
    const maxSpin = 220; // deg/s when seeking

    // Compute target rotation so that index is at FRONT_ANGLE_DEG
    // condition: index*step + rotation ≡ FRONT_ANGLE_DEG (mod 360)
    const desiredRotation = FRONT_ANGLE_DEG - index * stepDeg;
    // Choose nearest equivalent angle to current rotation for shortest spin
    let delta = desiredRotation - rotationDegRef.current;
    // wrap into [-180, 180]
    delta = ((delta + 180) % 360) - 180;
    const targetRotation = rotationDegRef.current + delta;

    setFocusedIndex(index);
    setFocusedFlipped(false);
    selectedIndexRef.current = index;
    targetRotationRef.current = targetRotation;

    // Animate: push target speed towards the right direction
    const dir = delta >= 0 ? 1 : -1;
    targetSpeedDegPerSecRef.current = dir * maxSpin;
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (modeRef.current !== 'hovering') return;
      const rect = container.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const norm = clamp((e.clientX - centerX) / (rect.width / 2), -1, 1);
      // Map -1..1 to speed boost and direction
      const base = 10; // deg/s
      const boost = 160; // max extra |deg/s|
      targetSpeedDegPerSecRef.current = base + norm * boost;
    };

    const handleEnter = () => {
      if (modeRef.current !== 'seeking' && modeRef.current !== 'stopped') {
        modeRef.current = 'hovering';
      }
    };
    const handleLeave = () => {
      if (modeRef.current !== 'seeking' && modeRef.current !== 'stopped') {
        modeRef.current = 'idle';
        targetSpeedDegPerSecRef.current = 10;
      }
    };

    container.addEventListener('mousemove', handleMouseMove);
    container.addEventListener('mouseenter', handleEnter);
    container.addEventListener('mouseleave', handleLeave);
    return () => {
      container.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('mouseenter', handleEnter);
      container.removeEventListener('mouseleave', handleLeave);
    };
  }, []);

  // Derived rendering helpers
  const rotationNormalizedDeg = ((rotationDeg % 360) + 360) % 360;

  // Compute front index (top of wheel) and pick a small window around it
  const windowRadius = Math.floor(Math.min(VISIBLE_CAP, itemCount) / 2) + OVERSCAN; // number to each side
  const frontIndex = useMemo(() => {
    // baseAngle + rotation ≈ 0 at the visual top -> i*step ≈ -rotation
    const estimate = Math.round((-rotationNormalizedDeg) / stepDeg);
    const idx = ((estimate % itemCount) + itemCount) % itemCount;
    return idx;
  }, [rotationNormalizedDeg, stepDeg, itemCount]);

  const indicesToRender = useMemo(() => {
    const indices: number[] = [];
    for (let offset = -windowRadius; offset <= windowRadius; offset += 1) {
      const idx = (frontIndex + offset + itemCount) % itemCount;
      indices.push(idx);
    }
    return indices;
  }, [frontIndex, itemCount, windowRadius]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        height: containerHeight,
        pointerEvents: 'auto',
        zIndex: 30,
        overflow: 'hidden', // hide the lower half of the wheel
        userSelect: 'none',
      }}
    >
      {/* Wheel container centered at bottom, we position items around a circle */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: -(effectiveRadius + downwardOffset), // push the circle center further below to show less than a semicircle
          transform: 'translateX(-50%)',
          width: effectiveRadius * 2,
          height: effectiveRadius * 2,
          pointerEvents: 'none', // allow cards to receive clicks only
        }}
      >
        {indicesToRender.map((index) => {
          const exec = execs[index];
          const baseAngle = index * stepDeg;
          const angle = baseAngle + rotationNormalizedDeg;
          const angleRad = (angle * Math.PI) / 180;

          // Depth sorting so front-most cards overlap nicely
          const zIndex = 1000 + Math.round(500 * Math.cos(angleRad));

          return (
            <div
              key={exec.id}
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-${effectiveRadius}px) rotate(${-angle}deg) scale(${CARD_SCALE})`,
                transformOrigin: 'center',
                zIndex,
                pointerEvents: 'auto',
                willChange: 'transform',
              }}
            >
              <Card
                exec={exec}
                controlledFlipped={focusedIndex === index ? focusedFlipped : undefined}
                onCardClick={() => {
                  // If clicking the already-centered card, toggle behavior
                  if (focusedIndex === index && focusedFlipped) {
                    // resume auto-scroll
                    modeRef.current = 'idle';
                    targetSpeedDegPerSecRef.current = 10;
                    setFocusedIndex(null);
                    setFocusedFlipped(false);
                    targetRotationRef.current = null;
                    selectedIndexRef.current = null;
                  } else {
                    // If already seeking a different index, replace target
                    centerAndFlip(index);
                  }
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Carousel;
