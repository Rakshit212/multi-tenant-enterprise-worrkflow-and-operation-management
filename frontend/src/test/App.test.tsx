import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppRoutes } from "../App";
import { AuthProvider } from "../contexts/AuthContext";
import { ThemeProvider } from "../contexts/ThemeContext";
import { ToastProvider } from "../contexts/ToastContext";

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[path]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

describe("EnterpriseFlow Frontend Routing & Auth UI", () => {
  it("redirects unauthenticated users from /dashboard to /login", () => {
    localStorage.clear();
    renderAt("/dashboard");
    expect(screen.getByRole("heading", { name: /EnterpriseFlow/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign In/i })).toBeInTheDocument();
  });

  it("fills seeded demo account credentials on quick-fill click", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    renderAt("/login");
    const demoBtn = screen.getByRole("button", { name: /Acme Org Admin/i });
    await user.click(demoBtn);

    const emailInput = screen.getByPlaceholderText("you@company.com") as HTMLInputElement;
    expect(emailInput.value).toBe("admin@acme-demo.enterpriseflow.dev");
  });

  it("renders organization workspace registration page", () => {
    localStorage.clear();
    renderAt("/register");
    expect(screen.getByText(/Create Workspace/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Create Account & Organization/i })
    ).toBeInTheDocument();
  });
});
