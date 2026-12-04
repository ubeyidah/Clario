"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { FormEvent } from "react";
import { toast } from "sonner";

type EmailFormMode = "sign-in" | "sign-up";

const SignInForm = () => {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [mode, setMode] = useState<EmailFormMode>("sign-in");
  const [githubPending, startGithubTransaction] = useTransition();
  const [googlePending, startGoogleTransaction] = useTransition();
  const [emailPending, startEmailTransaction] = useTransition();

  async function signInWithGithub() {
    startGithubTransaction(async () => {
      await authClient.signIn.social({
        provider: "github",
        callbackURL: "/",
        fetchOptions: {
          onError: () => {
            toast.error(
              "Login with GitHub failed. Please try again or use another login method.",
            );
          },
        },
      });
    });
  }

  async function signInWithGoogle() {
    startGoogleTransaction(async () => {
      await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
        fetchOptions: {
          onError: () => {
            toast.error(
              "Login with Google failed. Please try again or use another login method.",
            );
          },
        },
      });
    });
  }

  const handleEmailLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (mode === "sign-up" && password.length < 8) {
      toast.error("Password must be at least 8 characters long.");
      return;
    }

    startEmailTransaction(async () => {
      const fetchOptions = {
        onError: ({ error }: { error: { message?: string } }) => {
          toast.error(error.message || "Email and password authentication failed.");
        },
        onSuccess: () => {
          toast.success(mode === "sign-up" ? "Account created." : "Signed in.");
          router.replace("/");
          router.refresh();
        },
      };

      if (mode === "sign-up") {
        await authClient.signUp.email({
          name,
          email,
          password,
          callbackURL: "/",
          fetchOptions,
        });
        return;
      }

      await authClient.signIn.email({
        email,
        password,
        callbackURL: "/",
        fetchOptions,
      });
    });
  };

  const shouldDisable = emailPending || githubPending || googlePending;

  return (
    <Card className="border-none bg-transparent">
      <CardHeader className="text-center">
        <CardTitle>{mode === "sign-up" ? "Create your account" : "Welcome back!"}</CardTitle>
        <CardDescription>
          {mode === "sign-up"
            ? "Create an account with your email and password."
            : "Sign in with GitHub, Google, or your email and password."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Button
          disabled={shouldDisable}
          variant="secondary"
          className="w-full"
          onClick={signInWithGithub}
        >
          {githubPending ? (
            <Spinner />
          ) : (
            <>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="1.2em"
                height="1.2em"
                viewBox="0 0 24 24"
              >
                <path
                  fill="currentColor"
                  d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34c-.46-1.16-1.11-1.47-1.11-1.47c-.91-.62.07-.6.07-.6c1 .07 1.53 1.03 1.53 1.03c.87 1.52 2.34 1.07 2.91.83c.09-.65.35-1.09.63-1.34c-2.22-.25-4.55-1.11-4.55-4.92c0-1.11.38-2 1.03-2.71c-.1-.25-.45-1.29.1-2.64c0 0 .84-.27 2.75 1.02c.79-.22 1.65-.33 2.5-.33s1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02c.55 1.35.2 2.39.1 2.64c.65.71 1.03 1.6 1.03 2.71c0 3.82-2.34 4.66-4.57 4.91c.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2"
                />
              </svg>
              Sign in with GitHub
            </>
          )}
        </Button>
        <Button
          disabled={shouldDisable}
          variant="secondary"
          className="w-full"
          onClick={signInWithGoogle}
        >
          {googlePending ? (
            <Spinner />
          ) : (
            <>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="1em"
                height="1em"
                viewBox="0 0 256 262"
              >
                <path
                  fill="#4285F4"
                  d="M255.878 133.451c0-10.734-.871-18.567-2.756-26.69H130.55v48.448h71.947c-1.45 12.04-9.283 30.172-26.69 42.356l-.244 1.622l38.755 30.023l2.685.268c24.659-22.774 38.875-56.282 38.875-96.027"
                />
                <path
                  fill="#34A853"
                  d="M130.55 261.1c35.248 0 64.839-11.605 86.453-31.622l-41.196-31.913c-11.024 7.688-25.82 13.055-45.257 13.055c-34.523 0-63.824-22.773-74.269-54.25l-1.531.13l-40.298 31.187l-.527 1.465C35.393 231.798 79.49 261.1 130.55 261.1"
                />
                <path
                  fill="#FBBC05"
                  d="M56.281 156.37c-2.756-8.123-4.351-16.827-4.351-25.82c0-8.994 1.595-17.697 4.206-25.82l-.073-1.73L15.26 71.312l-1.335.635C5.077 89.644 0 109.517 0 130.55s5.077 40.905 13.925 58.602z"
                />
                <path
                  fill="#EB4335"
                  d="M130.55 50.479c24.514 0 41.05 10.589 50.479 19.438l36.844-35.974C195.245 12.91 165.798 0 130.55 0C79.49 0 35.393 29.301 13.925 71.947l42.211 32.783c10.59-31.477 39.891-54.251 74.414-54.251"
                />
              </svg>
              Sign in with Google
            </>
          )}
        </Button>
        <div className="relative text-center text-sm after:absolute after:inset-0 after:top-1/2 after:z-0 after:border-t after:border-border after:flex after:items-center">
          <span className="relative z-10 bg-background px-2 text-muted-foreground">
            Or use email
          </span>
        </div>
        <form onSubmit={handleEmailLogin} className="grid gap-3">
          {mode === "sign-up" && (
            <div className="grid gap-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              type="email"
              placeholder="Email address"
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              type="password"
              required
              minLength={mode === "sign-up" ? 8 : undefined}
            />
          </div>
          <Button type="submit" disabled={shouldDisable}>
            {emailPending ? (
              <Spinner />
            ) : mode === "sign-up" ? (
              "Create account"
            ) : (
              "Sign in with email"
            )}
          </Button>
        </form>
        <p className="text-center text-sm text-muted-foreground">
          {mode === "sign-up" ? "Already have an account?" : "New to Clario?"}{" "}
          <button
            type="button"
            className="font-medium text-primary underline-offset-4 hover:underline"
            onClick={() => setMode(mode === "sign-up" ? "sign-in" : "sign-up")}
          >
            {mode === "sign-up" ? "Sign in" : "Create an account"}
          </button>
        </p>
      </CardContent>
    </Card>
  );
};

export default SignInForm;
