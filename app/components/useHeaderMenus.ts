"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type HeaderMenu = "nav" | "more" | "apply" | "contact";

type Region = { contains(node: Node | null): boolean } | null;

/** Clicking the open menu's trigger closes it; any other trigger switches to that menu. */
export const nextOpenMenu = (current: HeaderMenu | null, menu: HeaderMenu): HeaderMenu | null =>
  current === menu ? null : menu;

export const isInsideRegions = (target: Node | null, regions: Region[]) =>
  regions.some((region) => !!region && region.contains(target));

/**
 * One header dropdown open at a time. While a menu is open, a single capture-phase
 * pointerdown listener (mouse, touch, pen) closes it on outside presses, and Escape
 * closes it and returns focus to its trigger. Listeners exist only while a menu is open.
 */
export function useHeaderMenus() {
  const [openMenu, setOpenMenu] = useState<HeaderMenu | null>(null);
  const navTriggerRef = useRef<HTMLDivElement>(null);
  const navDrawerRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const applyRef = useRef<HTMLDivElement>(null);
  const contactRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    // The first region holds the trigger button; the nav menu also owns its mobile drawer.
    const regions = () =>
      ({
        nav: [navTriggerRef.current, navDrawerRef.current],
        more: [moreRef.current],
        apply: [applyRef.current],
        contact: [contactRef.current],
      })[openMenu];

    const onPointerDown = (event: PointerEvent) => {
      if (!isInsideRegions(event.target as Node | null, regions())) setOpenMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenMenu(null);
      regions()[0]?.querySelector<HTMLElement>("button")?.focus();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  const toggleMenu = useCallback((menu: HeaderMenu) => setOpenMenu((current) => nextOpenMenu(current, menu)), []);
  const closeMenus = useCallback(() => setOpenMenu(null), []);

  return { openMenu, toggleMenu, closeMenus, navTriggerRef, navDrawerRef, moreRef, applyRef, contactRef };
}
