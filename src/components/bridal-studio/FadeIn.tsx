import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

type IntrinsicTag = keyof React.JSX.IntrinsicElements;

const motionTagCache = new Map<IntrinsicTag, ReturnType<typeof motion.create>>();

function getMotionComponent(tag: IntrinsicTag) {
  let Comp = motionTagCache.get(tag);
  if (!Comp) {
    Comp = motion.create(tag);
    motionTagCache.set(tag, Comp);
  }
  return Comp;
}

interface FadeInProps {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  x?: number;
  y?: number;
  as?: IntrinsicTag;
  className?: string;
  style?: React.CSSProperties;
}

export function FadeIn({
  children,
  delay = 0,
  duration = 0.7,
  x = 0,
  y = 30,
  as = 'div',
  className = '',
  style,
}: FadeInProps) {
  const reduced=useReducedMotion();
  const MotionTag = getMotionComponent(as) as React.ComponentType<Record<string, unknown>>;

  return (
    <MotionTag
      initial={reduced?false:{ opacity: 0, x, y }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, margin: '50px', amount: 0 }}
      transition={{
        duration:reduced?0:duration,
        delay:reduced?0:delay,
        ease: [0.25, 0.1, 0.25, 1],
      }}
      className={className}
      style={style}
    >
      {children}
    </MotionTag>
  );
}
