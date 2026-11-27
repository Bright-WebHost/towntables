import { login } from "../../actions";
import { cloud } from "../../../lib/store";

export const dynamic = "force-dynamic";

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#fbf8f1",
        padding: "1.5rem",
      }}
    >
      <form
        action={login}
        style={{
          width: "100%",
          maxWidth: 360,
          background: "#ffffff",
          border: "1px solid #e4dbcd",
          borderRadius: 18,
          padding: "2rem",
          boxShadow: "0 10px 30px rgba(16, 44, 74, 0.08)",
        }}
      >
        <div style={{ marginBottom: 22, textAlign: "center" }}>
          <img
            width="72"
            src="/crest.png"
            alt="Town Tables"
            style={{ margin: "0 auto 8px", display: "block" }}
          />
          <h1
            style={{
              margin: 0,
              fontSize: 28,
              fontWeight: 800,
              textTransform: "uppercase",
              color: "#102c4a",
              letterSpacing: "0.02em",
            }}
          >
            Town Tables
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#665538" }}>
            Staff dashboard · Attavar
          </p>
        </div>
        {error && (
          <p
            role="alert"
            style={{
              marginBottom: 12,
              borderRadius: 9,
              border: "1px solid #f5c6cb",
              background: "#fef2f2",
              padding: "10px 12px",
              fontSize: 13.5,
              fontWeight: 600,
              color: "#991b1b",
            }}
          >
            Sign-in failed. Check your staff credentials.
          </p>
        )}
        <div style={{ display: "grid", gap: 10 }}>
          {cloud && (
            <input
              style={{
                width: "100%",
                borderRadius: 10,
                border: "1px solid #e4dbcd",
                padding: "12px 14px",
                fontSize: 14,
              }}
              type="email"
              name="email"
              placeholder="Email"
              autoComplete="username"
              required
            />
          )}
          <input
            style={{
              width: "100%",
              borderRadius: 10,
              border: "1px solid #e4dbcd",
              padding: "12px 14px",
              fontSize: 14,
            }}
            type="password"
            name="password"
            placeholder="Password"
            autoComplete="current-password"
            required
          />
        </div>
        <button
          style={{
            marginTop: 14,
            width: "100%",
            borderRadius: 10,
            border: 0,
            background: "#102c4a",
            padding: "13px",
            fontWeight: 700,
            color: "#ffffff",
            fontSize: 15,
            cursor: "pointer",
          }}
        >
          Sign in
        </button>
        <div style={{ marginTop: 14, textAlign: "center" }}>
          <a
            href="/"
            style={{ fontSize: 13.5, color: "#665538", textDecoration: "underline" }}
          >
            Back to guest menu
          </a>
        </div>
      </form>
    </main>
  );
}
