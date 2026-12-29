"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import type { User } from "@supabase/supabase-js";
import useApp from "@/lib/useApp";
import { supabase } from "@/lib/supabase-client";
import { adminIdentity, isAdminUser } from "@/lib/admin";

import {
    LayoutDashboard,
    Share2,
    Trash2,
    Settings,
    LogOut,
    LoaderCircle,
} from "lucide-react";

gsap.registerPlugin(useGSAP);

const navItems = [
    { name: "Dashboard", href: "/home", icon: LayoutDashboard },
    { name: "Share", href: "/home/share", icon: Share2 },
    { name: "Trash", href: "/home/trash", icon: Trash2 },
    { name: "Settings", href: "/home/settings", icon: Settings },
] as const;

// Compact liquid-glass navigation used only on small screens.
function MobileBottomNavigation({
    activeRouteName = "",
    dashboardRef,
}: {
    activeRouteName?: string;
    dashboardRef?: { current: HTMLAnchorElement | null };
}) {
    const navigationRef = useRef<HTMLDivElement>(null);
    const activeIndicatorRef = useRef<HTMLDivElement>(null);
    const glassShineRef = useRef<HTMLDivElement>(null);
    const lastScrollYRef = useRef(0);
    const [isHidden, setIsHidden] = useState(false);

    useEffect(() => {
        lastScrollYRef.current = window.scrollY;

        const handleScroll = () => {
            const currentScrollY = window.scrollY;
            const previousScrollY = lastScrollYRef.current;

            if (currentScrollY <= 16) {
                setIsHidden(false);
                lastScrollYRef.current = currentScrollY;
            } else if (currentScrollY > previousScrollY + 8) {
                setIsHidden(true);
                lastScrollYRef.current = currentScrollY;
            } else if (currentScrollY < previousScrollY - 8) {
                setIsHidden(false);
                lastScrollYRef.current = currentScrollY;
            }
        };

        window.addEventListener("scroll", handleScroll, { passive: true });

        return () => {
            window.removeEventListener("scroll", handleScroll);
        };
    }, []);

    useGSAP(
        () => {
            const navigation = navigationRef.current;
            const indicator = activeIndicatorRef.current;

            if (!navigation || !indicator) return;

            const activeLink = activeRouteName
                ? Array.from(
                      navigation.querySelectorAll<HTMLAnchorElement>(
                          "[data-mobile-nav]"
                      )
                  ).find((link) => link.dataset.mobileNav === activeRouteName)
                : undefined;

            if (!activeLink) {
                gsap.to(indicator, {
                    autoAlpha: 0,
                    duration: 0.03,
                    overwrite: "auto",
                });
                return;
            }

            const navigationBounds = navigation.getBoundingClientRect();
            const activeLinkBounds = activeLink.getBoundingClientRect();

            gsap.to(indicator, {
                x: activeLinkBounds.left - navigationBounds.left,
                width: activeLinkBounds.width,
                autoAlpha: 1,
                duration: 0.03,
                ease: "power2.out",
                overwrite: "auto",
            });

            if (glassShineRef.current) {
                gsap.fromTo(
                    glassShineRef.current,
                    { xPercent: -150, autoAlpha: 0 },
                    {
                        xPercent: 180,
                        autoAlpha: 0.8,
                        duration: 0.03,
                        ease: "power1.out",
                        overwrite: "auto",
                    }
                );
            }
        },
        {
            scope: navigationRef,
            dependencies: [activeRouteName],
        }
    );

    return (
        <nav
            aria-label="Mobile navigation"
            aria-hidden={isHidden}
            inert={isHidden}
            className={`pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(10px,env(safe-area-inset-bottom))] transition-[transform,opacity] duration-300 ease-in-out motion-reduce:transition-none md:hidden ${
                isHidden
                    ? "translate-y-[120%] opacity-0"
                    : "translate-y-0 opacity-100"
            }`}
        >
            <div
                ref={navigationRef}
                className="pointer-events-auto relative isolate mx-auto flex h-[62px] w-[min(92vw,350px)] items-center overflow-hidden rounded-full border border-blue-100/90 bg-white/90 px-1.5 shadow-[0_8px_28px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl backdrop-saturate-150"
            >
                {/* Layered reflections create the liquid-glass surface. */}
                <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-full">
                    <div className="absolute inset-0 bg-gradient-to-b from-white/95 via-white/85 to-slate-50/90" />

                    <div className="absolute -left-7 -top-6 h-16 w-28 rounded-full bg-blue-100/55 blur-2xl" />

                    <div className="absolute -bottom-8 -right-7 h-20 w-28 rounded-full bg-slate-200/55 blur-2xl" />

                    <div
                        ref={glassShineRef}
                        className="absolute -left-1/2 top-0 h-full w-1/2 skew-x-[-22deg] bg-gradient-to-r from-transparent via-blue-100/70 to-transparent opacity-0"
                    />
                </div>

                {/* GSAP moves this glass highlight to the selected destination. */}
                <div
                    ref={activeIndicatorRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 top-[5px] z-[1] h-[50px] w-0 rounded-full border border-blue-100 bg-blue-50/90 opacity-0 shadow-[inset_0_1px_2px_rgba(255,255,255,0.9),0_2px_12px_rgba(37,99,235,0.1)] backdrop-blur-xl"
                />

                {navItems.map(({ name, href, icon: Icon }) => {
                    const active = activeRouteName === name;

                    return (
                        <Link
                            key={href}
                            href={href}
                            ref={
                                href === "/home"
                                    ? dashboardRef
                                    : undefined
                            }
                            title={name}
                            aria-label={name}
                            aria-current={active ? "page" : undefined}
                            data-mobile-nav={name}
                            className={`relative z-10 flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 transition-colors duration-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500/60 ${
                                active
                                    ? "text-blue-800"
                                    : "text-slate-600 hover:text-blue-700"
                            }`}
                        >
                            <Icon
                                size={19}
                                strokeWidth={active ? 2.5 : 1.9}
                                className="shrink-0"
                            />

                            <span className="max-w-full truncate text-[9px] font-semibold leading-tight">
                                {name}
                            </span>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}

// Get the signed-in user's display name.
function getUserName(user: User): string {
    const metadata = user.user_metadata ?? {};

    const value =
        metadata.full_name ||
        metadata.name ||
        metadata.display_name ||
        user.email?.split("@")[0] ||
        "User";

    return typeof value === "string" && value.trim()
        ? value.trim()
        : "User";
}

// Get the user's profile image.
function getAvatarUrl(user: User): string | null {
    const metadata = user.user_metadata ?? {};

    const possibleUrls = [
        metadata.avatar_url,
        metadata.picture,
        metadata.profile_image,
        metadata.photo_url,
    ];

    const avatarUrl = possibleUrls.find(
        (value) =>
            typeof value === "string" &&
            value.trim().length > 0
    );

    return typeof avatarUrl === "string"
        ? avatarUrl.trim()
        : null;
}

// Reusable user avatar.
function UserAvatar({
    user,
    size = 42,
}: {
    user: User;
    size?: number;
}) {
    const [imageFailed, setImageFailed] = useState(false);

    const name = getUserName(user);
    const avatarUrl = getAvatarUrl(user);
    const initial = name.charAt(0).toUpperCase() || "U";

    useEffect(() => {
        setImageFailed(false);
    }, [user.id, avatarUrl]);

    return (
        <div
            style={{ width: size, height: size }}
            title={name}
            className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/50 bg-gradient-to-br from-blue-500 via-blue-700 to-blue-950 text-lg font-extrabold text-white shadow-md ring-2 ring-blue-300/30"
        >
            {avatarUrl && !imageFailed ? (
                <Image
                    src={avatarUrl}
                    alt={`${name}'s profile`}
                    width={size}
                    height={size}
                    unoptimized
                    onError={() => setImageFailed(true)}
                    className="h-full w-full object-cover"
                />
            ) : (
                <span>{initial}</span>
            )}
        </div>
    );
}

// Navigation used by the desktop and mobile sidebar.
function NavigationLinks({
    pathname,
}: {
    pathname: string;
}) {
    const desktopDashboardRef = useRef<HTMLAnchorElement>(null);
    const mobileDashboardRef = useRef<HTMLAnchorElement>(null);

    const currentRoute = navItems.find((item) => {
        if (item.href === "/home") {
            return (
                pathname === "/home" ||
                pathname === "/home/project" ||
                pathname.startsWith("/home/project/")
            );
        }

        return (
            pathname === item.href ||
            pathname.startsWith(`${item.href}/`)
        );
    });

    const activeRouteName = currentRoute?.name ?? "";

    useEffect(() => {
        if (pathname !== "/home/project") return;

        const dashboardLink = [
            desktopDashboardRef.current,
            mobileDashboardRef.current,
        ].find(
            (link) =>
                link !== null &&
                link !== undefined &&
                link.getClientRects().length > 0
        );

        dashboardLink?.focus({ preventScroll: true });
    }, [pathname]);

    return (
        <>
            {/* Desktop and tablet navigation */}
            <nav
                aria-label="Main navigation"
                className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 py-5"
            >
                <p className="mb-4 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200/70">
                    Workspace
                </p>

                <div className="space-y-2">
                    {navItems.map(({ name, href, icon: Icon }) => {
                        const active = activeRouteName === name;

                        return (
                            <Link
                                key={href}
                                href={href}
                                ref={
                                    href === "/home"
                                        ? desktopDashboardRef
                                        : undefined
                                }
                                aria-label={name}
                                aria-current={
                                    active ? "page" : undefined
                                }
                                className={`group flex h-12 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition-colors duration-200 ${
                                    active
                                        ? "bg-white text-blue-800 shadow-lg"
                                        : "text-blue-50/85 hover:bg-white/15 hover:text-white"
                                }`}
                            >
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                                    <Icon
                                        size={21}
                                        strokeWidth={active ? 2.5 : 1.9}
                                        className="shrink-0 transition-transform duration-200 group-hover:scale-110"
                                    />
                                </span>

                                <span className="whitespace-nowrap">
                                    {name}
                                </span>
                            </Link>
                        );
                    })}
                </div>
            </nav>

            {/* Mobile bottom navigation */}
            <nav
                aria-label="Mobile navigation"
                className="fixed inset-x-0 bottom-0 z-50 border-t border-white/15 bg-blue-800 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 text-white shadow-[0_-8px_30px_rgba(30,64,175,0.2)] md:hidden"
            >
                <div className="mx-auto flex max-w-xl items-center justify-around gap-1">
                    {navItems.map(({ name, href, icon: Icon }) => {
                        const active = activeRouteName === name;

                        return (
                            <Link
                                key={href}
                                href={href}
                                ref={
                                    href === "/home"
                                        ? mobileDashboardRef
                                        : undefined
                                }
                                title={name}
                                aria-label={name}
                                aria-current={
                                    active ? "page" : undefined
                                }
                                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 transition-colors duration-200 ${
                                    active
                                        ? "bg-white text-blue-800 shadow-md"
                                        : "text-blue-100 hover:bg-white/10 hover:text-white"
                                }`}
                            >
                                <Icon
                                    size={21}
                                    strokeWidth={active ? 2.5 : 1.9}
                                />

                                <span className="max-w-full truncate text-[10px] font-semibold">
                                    {name}
                                </span>
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </>
    );
}

// Displayed while Next.js resolves the pathname.
function SliderFallback() {
    return (
        <>
            {/* Desktop and tablet fallback */}
            <aside
                aria-label="Loading navigation"
                aria-busy="true"
                className="fixed left-0 top-0 z-40 hidden h-dvh w-[250px] shrink-0 flex-col overflow-hidden bg-gradient-to-b from-blue-700 via-blue-800 to-blue-950 text-white shadow-xl shadow-blue-950/15 md:flex"
            >
                {/* Logo */}
                <div className="flex h-[76px] shrink-0 items-center border-b border-white/15 px-4">
                    <Link
                        href="/home"
                        title="Easeway"
                        className="flex min-w-0 items-center gap-3"
                    >
                        <Image
                            src="/easeway-logo.png"
                            alt="Easeway logo"
                            width={65}
                            height={65}
                            priority
                            className="h-[65px] w-[65px] shrink-0 rounded-full object-contain"
                        />

                        <span className="whitespace-nowrap text-xl font-extrabold tracking-tight">
                            Easeway
                        </span>
                    </Link>
                </div>

                {/* Navigation loading placeholder */}
                <nav
                    aria-label="Main navigation loading"
                    className="min-h-0 flex-1 overflow-hidden px-3 py-5"
                >
                    <p className="mb-4 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200/70">
                        Workspace
                    </p>

                    <div className="space-y-2">
                        {navItems.map(({ name, href, icon: Icon }) => (
                            <Link
                                key={href}
                                href={href}
                                className="group flex h-12 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold text-blue-50/85 transition-colors hover:bg-white/15 hover:text-white"
                            >
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                                    <Icon size={21} strokeWidth={1.9} />
                                </span>

                                <span>{name}</span>
                            </Link>
                        ))}
                    </div>
                </nav>

                {/* Profile loading placeholder */}
                <div className="mt-auto shrink-0 border-t border-white/15 p-3">
                    <div className="rounded-2xl border border-white/10 bg-white/10 p-3">
                        <div className="flex items-center gap-3">
                            <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-white/15">
                                <LoaderCircle
                                    size={20}
                                    className="animate-spin text-blue-100"
                                />
                            </div>

                            <div className="min-w-0 flex-1">
                                <div className="h-3 w-24 animate-pulse rounded-full bg-white/25" />

                                <div className="mt-2 h-2.5 w-32 max-w-full animate-pulse rounded-full bg-white/15" />
                            </div>
                        </div>

                        <button
                            type="button"
                            disabled
                            aria-busy="true"
                            className="mt-3 flex w-full cursor-wait items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-xs font-bold text-white/80"
                        >
                            <LoaderCircle
                                size={15}
                                className="animate-spin"
                            />
                            Loading account...
                        </button>
                    </div>
                </div>
            </aside>

            {/* Mobile fallback navigation */}
            <MobileBottomNavigation />
        </>
    );
}

function isPublicSharePath(path: string) {
    return path.startsWith("/home/share/");
}

function hasAuthCallbackParams() {
    if (typeof window === "undefined") return false;
    const url = new URL(window.location.href);
    const hash = url.hash;
    return (
        url.searchParams.has("code") ||
        hash.includes("access_token=") ||
        hash.includes("refresh_token=")
    );
}

function SliderContent() {
    const pathname = usePathname();
    const router = useRouter();
    const mobileDashboardRef = useRef<HTMLAnchorElement>(null);
    const pathnameRef = useRef(pathname);

    useEffect(() => {
        pathnameRef.current = pathname;
    }, [pathname]);

    const {
        setanotherOne,
        setAuthInitialized,
        isAuthenticated,
        setIsAuthenticated,
    } = useApp();

    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    const [confirmSignOut, setConfirmSignOut] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    const [signOutError, setSignOutError] = useState("");

    // Redirect immediately if auth check determines user is not logged in on a protected page.
    useEffect(() => {
        if (
            isAuthenticated === false &&
            !isPublicSharePath(pathname) &&
            !hasAuthCallbackParams()
        ) {
            router.replace("/");
        }
    }, [isAuthenticated, pathname, router]);

    // Load and synchronize the authenticated user.
    useEffect(() => {
        let mounted = true;
        let syncVersion = 0;

        const redirectIfProtected = () => {
            if (
                !isPublicSharePath(pathnameRef.current) &&
                !hasAuthCallbackParams()
            ) {
                router.replace("/");
            }
        };

        async function syncAuthenticatedUser(
            authenticatedUser: User | null
        ) {
            const currentVersion = ++syncVersion;

            try {
                if (!authenticatedUser?.email) {
                    if (
                        !mounted ||
                        currentVersion !== syncVersion
                    ) {
                        return;
                    }

                    setUser(null);
                    setIsAuthenticated(false);

                    setanotherOne({
                        id: "",
                        email: "",
                    });

                    setAuthInitialized(true);
                    setLoading(false);
                    redirectIfProtected();
                    return;
                }

                setIsAuthenticated(true);

                // Save the authenticated user to easeway_users.
                const { error } = await supabase
                    .from("easeway_users")
                    .upsert(
                        {
                            id: authenticatedUser.id,
                            email: authenticatedUser.email,
                        },
                        {
                            onConflict: "id",
                        }
                    );

                if (error) {
                    throw error;
                }

                if (
                    !mounted ||
                    currentVersion !== syncVersion
                ) {
                    return;
                }

                setUser(authenticatedUser);

                setanotherOne({
                    id: authenticatedUser.id,
                    email: authenticatedUser.email,
                });
                if (isAdminUser(authenticatedUser)) {
                    router.replace(
                        `/admin?id=${encodeURIComponent(adminIdentity.id)}`
                    );
                    return;
                }
            } catch (error) {
                console.error(
                    "Unable to synchronize authenticated user:",
                    error
                );

                if (
                    !mounted ||
                    currentVersion !== syncVersion
                ) {
                    return;
                }

                // Keep the authenticated user visible even if
                // database synchronization fails.
                setUser(authenticatedUser);
                setIsAuthenticated(Boolean(authenticatedUser?.email));

                setanotherOne({
                    id: "",
                    email: "",
                });
            } finally {
                if (
                    mounted &&
                    currentVersion === syncVersion
                ) {
                    setAuthInitialized(true);
                    setLoading(false);
                }
            }
        }

        // Fast local check first, then independent background server verification.
        async function loadUser() {
            try {
                const { data: sessionData } =
                    await supabase.auth.getSession();

                if (!mounted) return;

                if (!sessionData.session?.user && !hasAuthCallbackParams()) {
                    setUser(null);
                    setIsAuthenticated(false);
                    setanotherOne({
                        id: "",
                        email: "",
                    });
                    setAuthInitialized(true);
                    setLoading(false);
                    redirectIfProtected();
                    return;
                }

                if (sessionData.session?.user) {
                    setIsAuthenticated(true);
                }

                const { data, error } =
                    await supabase.auth.getUser();

                if (!mounted) return;

                if (error) {
                    throw error;
                }

                await syncAuthenticatedUser(data.user);
            } catch (error) {
                console.error(
                    "Unable to load authenticated user:",
                    error
                );

                if (mounted) {
                    setUser(null);
                    setIsAuthenticated(false);

                    setanotherOne({
                        id: "",
                        email: "",
                    });

                    setAuthInitialized(true);
                    setLoading(false);
                    redirectIfProtected();
                }
            }
        }

        void loadUser();

        // Listen for login and logout events.
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange(
            (event, session) => {
                if (
                    !mounted ||
                    event === "INITIAL_SESSION" ||
                    event === "TOKEN_REFRESHED"
                ) {
                    return;
                }

                const authenticatedUser =
                    session?.user ?? null;

                // Defer database operations outside the
                // Supabase authentication callback.
                window.setTimeout(() => {
                    if (!mounted) return;

                    setAuthInitialized(false);
                    void syncAuthenticatedUser(
                        authenticatedUser
                    );
                }, 0);
            }
        );

        return () => {
            mounted = false;
            subscription.unsubscribe();
        };
    }, [router, setanotherOne, setAuthInitialized, setIsAuthenticated]);

    // Determine the active route.
    const currentRoute = navItems.find((item) => {
        if (item.href === "/home") {
            return (
                pathname === "/home" ||
                pathname === "/home/project" ||
                pathname.startsWith("/home/project/")
            );
        }

        return (
            pathname === item.href ||
            pathname.startsWith(`${item.href}/`)
        );
    });

    const activeRouteName = currentRoute?.name ?? "";

    useEffect(() => {
        if (pathname !== "/home/project") return;

        const dashboardLink = mobileDashboardRef.current;

        if (dashboardLink?.getClientRects().length) {
            dashboardLink.focus({ preventScroll: true });
        }
    }, [pathname]);

    // Sign out of Supabase.
    async function handleSignOut() {
        if (signingOut) return;

        setSigningOut(true);
        setSignOutError("");

        try {
            const { error } = await supabase.auth.signOut();

            if (error) {
                throw error;
            }

            setUser(null);
            setIsAuthenticated(false);

            setanotherOne({
                id: "",
                email: "",
            });

            setConfirmSignOut(false);

            router.replace("/");
            router.refresh();
        } catch (error) {
            console.error("Sign out failed:", error);

            setSignOutError(
                "Unable to sign out. Please try again."
            );
        } finally {
            setSigningOut(false);
        }
    }

    function openSignOut() {
        setSignOutError("");
        setConfirmSignOut(true);
    }

    return (
        <>
            {/* Desktop and tablet sidebar */}
            <aside className="fixed left-0 top-0 z-40 hidden h-dvh w-[250px] shrink-0 flex-col overflow-hidden bg-gradient-to-b from-blue-700 via-blue-800 to-blue-950 text-white shadow-xl shadow-blue-950/15 md:flex">

                {/* Logo header */}
                <div className="flex h-[76px] shrink-0 items-center border-b border-white/15 px-4">
                    <Link
                        href="/home"
                        title="Easeway"
                        className="flex min-w-0 items-center gap-3"
                    >
                        <Image
                            src="/easeway-logo.png"
                            alt="Easeway logo"
                            width={65}
                            height={65}
                            priority
                            className="h-[65px] w-[65px] shrink-0 rounded-full object-contain"
                        />

                        <span className="whitespace-nowrap text-xl font-extrabold tracking-tight">
                            Easeway
                        </span>
                    </Link>
                </div>

                <NavigationLinks pathname={pathname} />

                {/* User profile */}
                <div className="mt-auto max-h-[45%] shrink-0 overflow-y-auto border-t border-white/15 p-3">
                    {loading ? (
                        <div className="flex justify-center py-4">
                            <LoaderCircle
                                size={22}
                                className="animate-spin text-blue-200"
                            />
                        </div>
                    ) : user ? (
                        <div className="rounded-2xl border border-white/10 bg-white/10 p-3">
                            <div className="flex min-w-0 items-center gap-3">
                                <UserAvatar user={user} size={67} />

                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-bold">
                                        {getUserName(user)}
                                    </p>

                                    <p className="truncate text-[11px] text-blue-100/75">
                                        {user.email || "Signed-in user"}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={openSignOut}
                                className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-xs font-bold transition hover:bg-red-500/90 focus:outline-none focus:ring-2 focus:ring-white/70"
                            >
                                <LogOut size={16} />
                                Sign out
                            </button>
                        </div>
                    ) : (
                        <Link
                            href="/"
                            className="flex h-11 w-full items-center justify-center rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-blue-800 shadow-lg transition hover:bg-blue-50"
                        >
                            Sign up
                        </Link>
                    )}
                </div>
            </aside>

            {/* Mobile bottom navigation */}
            <MobileBottomNavigation
                activeRouteName={activeRouteName}
                dashboardRef={mobileDashboardRef}
            />

            {/* Sign-out confirmation modal */}
            {confirmSignOut && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"
                    onMouseDown={(event) => {
                        if (
                            event.target === event.currentTarget &&
                            !signingOut
                        ) {
                            setConfirmSignOut(false);
                            setSignOutError("");
                        }
                    }}
                >
                    <section
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="signout-title"
                        aria-describedby="signout-description"
                        className="my-auto w-full max-w-sm rounded-3xl border border-blue-100 bg-white p-6 text-slate-800 shadow-2xl"
                    >
                        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                            <LogOut size={23} />
                        </div>

                        <h2
                            id="signout-title"
                            className="text-xl font-extrabold"
                        >
                            Sign out?
                        </h2>

                        <p
                            id="signout-description"
                            className="mt-2 text-sm leading-6 text-slate-500"
                        >
                            Are you sure you want to sign out of your Easeway
                            account?
                        </p>

                        {signOutError && (
                            <p
                                role="alert"
                                className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700"
                            >
                                {signOutError}
                            </p>
                        )}

                        <div className="mt-6 flex gap-3">
                            <button
                                type="button"
                                disabled={signingOut}
                                onClick={() => {
                                    setConfirmSignOut(false);
                                    setSignOutError("");
                                }}
                                className="flex-1 cursor-pointer rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                disabled={signingOut}
                                onClick={handleSignOut}
                                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {signingOut && (
                                    <LoaderCircle
                                        size={16}
                                        className="animate-spin"
                                    />
                                )}

                                {signingOut
                                    ? "Signing out..."
                                    : "Yes, sign out"}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </>
    );
}

// Suspense catches the dynamic pathname hook.
export default function Slider() {
    return (
        <Suspense fallback={<SliderFallback />}>
            <SliderContent />
        </Suspense>
    );
}