import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Shield, RefreshCw, CheckCircle, Ban } from "lucide-react";
import { adminListUsers, adminUpdateUserStatus } from "../services/authService";
import { useAuth } from "../context/AuthContext";
import "../index.css";

function formatTimestamp(ts) {
  if (!ts) return "—";
  if (typeof ts.toDate === "function") {
    return ts.toDate().toLocaleString();
  }
  return new Date(ts).toLocaleString();
}

const AdminPage = () => {
  const { currentUser, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingUid, setUpdatingUid] = useState(null);

  const loadUsers = async () => {
    setLoading(true);
    setError("");
    try {
      const list = await adminListUsers(100);
      setUsers(list);
    } catch (err) {
      setError(err.message || "Unable to load users. Ensure your account has admin authorization.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadUsers();
    }
  }, [isAdmin]);

  const handleToggleStatus = async (user) => {
    if (user.uid === currentUser?.uid) return;
    const nextStatus = user.status === "suspended" ? "active" : "suspended";
    setUpdatingUid(user.uid);
    try {
      await adminUpdateUserStatus(user.uid, nextStatus);
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, status: nextStatus } : u))
      );
    } catch (err) {
      setError(err.message || "Failed to update user status.");
    } finally {
      setUpdatingUid(null);
    }
  };

  return (
    <div style={{ minHeight: "100vh", width: "100%", padding: "2rem", overflowY: "auto" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "1.5rem",
            gap: "1rem",
            flexWrap: "wrap"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <button
              type="button"
              className="topbar-btn"
              onClick={() => navigate("/chat")}
            >
              <ArrowLeft size={16} />
              <span>Back to Chat</span>
            </button>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Shield size={20} color="#6366f1" />
              <h2 style={{ margin: 0, fontSize: "1.35rem" }}>Admin User Management</h2>
            </div>
          </div>

          <button type="button" className="topbar-btn" onClick={loadUsers} disabled={loading}>
            <RefreshCw size={15} />
            <span>{loading ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>

        {error && <div className="error-message" style={{ marginBottom: "1rem" }}>{error}</div>}

        <div
          style={{
            background: "rgba(255,255,255,0.03)",
            border: "1px solid var(--border-color)",
            borderRadius: "1rem",
            overflowX: "auto",
            backdropFilter: "blur(16px)"
          }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.9rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-color)", color: "var(--text-secondary)" }}>
                <th style={{ padding: "1rem" }}>Full Name</th>
                <th style={{ padding: "1rem" }}>Email</th>
                <th style={{ padding: "1rem" }}>Provider</th>
                <th style={{ padding: "1rem" }}>Registered</th>
                <th style={{ padding: "1rem" }}>Last Login</th>
                <th style={{ padding: "1rem" }}>Status</th>
                <th style={{ padding: "1rem" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: "2rem", textAlign: "center", color: "var(--text-secondary)" }}>
                    Loading registered users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: "2rem", textAlign: "center", color: "var(--text-secondary)" }}>
                    No registered users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.uid} style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                    <td style={{ padding: "0.9rem 1rem", fontWeight: 500 }}>{u.fullName || "—"}</td>
                    <td style={{ padding: "0.9rem 1rem" }}>{u.email}</td>
                    <td style={{ padding: "0.9rem 1rem", color: "var(--text-secondary)" }}>
                      {u.authProvider || "password"}
                    </td>
                    <td style={{ padding: "0.9rem 1rem", color: "var(--text-secondary)" }}>
                      {formatTimestamp(u.createdAt)}
                    </td>
                    <td style={{ padding: "0.9rem 1rem", color: "var(--text-secondary)" }}>
                      {formatTimestamp(u.lastLoginAt)}
                    </td>
                    <td style={{ padding: "0.9rem 1rem" }}>
                      <span
                        style={{
                          padding: "0.2rem 0.6rem",
                          borderRadius: "999px",
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          background:
                            u.status === "suspended"
                              ? "rgba(239, 68, 68, 0.16)"
                              : u.status === "pending_verification"
                              ? "rgba(245, 158, 11, 0.16)"
                              : "rgba(34, 197, 94, 0.16)",
                          color:
                            u.status === "suspended"
                              ? "#fca5a5"
                              : u.status === "pending_verification"
                              ? "#fcd34d"
                              : "#86efac"
                        }}
                      >
                        {u.status || "active"}
                      </span>
                    </td>
                    <td style={{ padding: "0.9rem 1rem" }}>
                      {u.uid === currentUser?.uid ? (
                        <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Current Admin</span>
                      ) : (
                        <button
                          type="button"
                          className="topbar-btn"
                          disabled={updatingUid === u.uid}
                          onClick={() => handleToggleStatus(u)}
                        >
                          {u.status === "suspended" ? (
                            <>
                              <CheckCircle size={14} color="#86efac" />
                              <span>Activate</span>
                            </>
                          ) : (
                            <>
                              <Ban size={14} color="#fca5a5" />
                              <span>Suspend</span>
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminPage;
