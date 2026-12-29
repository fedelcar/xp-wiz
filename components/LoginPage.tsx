"use client";

import { signIn } from "next-auth/react";
import { XpLogo } from "./XpLogo";

export function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-page px-5 py-10">
      <div className="w-full max-w-sm flex flex-col gap-8">
        <div className="flex flex-col gap-4">
          <XpLogo size={64} />
          <h1 className="font-black text-5xl leading-none tracking-tight">XP Wiz</h1>
          <span className="w-7 h-1 rounded-full bg-af-red" aria-hidden="true" />
          <p className="text-lg font-semibold">Flying Blue status tracker</p>
        </div>

        <div className="card bg-hero text-white p-6 flex flex-col gap-2">
          <p className="text-[15px] leading-relaxed text-white">
            Track your Air France / KLM Flying Blue XP and see how close you are to Silver, Gold, Platinum and Ultimate.
          </p>
        </div>

        <button
          type="button"
          onClick={() => signIn("google")}
          className="btn-secondary h-12 w-full text-[15px]"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          Continue with Google
        </button>

        <p className="hint text-center">Your data is private and only visible to you.</p>
      </div>
    </div>
  );
}
