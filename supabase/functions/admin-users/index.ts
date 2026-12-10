import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const translate = (m: string) => {
  if (/weak|easy to guess|pwned/i.test(m)) return "Senha muito fraca ou conhecida em vazamentos. Escolha uma senha mais forte (misture letras, números e símbolos).";
  if (/already been registered|already exists/i.test(m)) return "Já existe um usuário com este e-mail.";
  if (/at least/i.test(m) && /password/i.test(m)) return "Senha deve ter pelo menos 6 caracteres";
  if (/invalid.*email/i.test(m)) return "E-mail inválido.";
  return m;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") ?? "";

    // Verify caller and check admin role
    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(url, service);
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .eq("role", "admin")
      .maybeSingle();
    const body = await req.json();
    const action = body.action as "list" | "create" | "delete" | "update" | "updateSelf";
    if (!roleRow && action !== "updateSelf") {
      return new Response(JSON.stringify({ error: "Apenas administradores" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "list") {
      const { data: list, error } = await admin.auth.admin.listUsers({ perPage: 200 });
      if (error) throw error;
      const { data: roles } = await admin.from("user_roles").select("user_id, role");
      const { data: profiles } = await admin.from("profiles").select("id, username");
      const merged = list.users.map((u) => ({
        id: u.id,
        email: u.email ?? "",
        username: profiles?.find((p) => p.id === u.id)?.username ?? (u.email ?? "").split("@")[0],
        role: roles?.find((r) => r.user_id === u.id)?.role ?? "user",
        createdAt: u.created_at,
      }));
      return new Response(JSON.stringify({ users: merged }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create") {
      const { email, password, username, role } = body;
      if (!email || !password) {
        return new Response(JSON.stringify({ error: "Email e senha obrigatórios" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: created, error } = await admin.auth.admin.createUser({
        email, password,
        email_confirm: true,
        user_metadata: { username: username || email.split("@")[0] },
      });
      if (error) {
        return new Response(JSON.stringify({ error: translate(error.message) }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Set role (trigger creates default 'user'; upgrade to admin if requested)
      if (role === "admin" && created.user) {
        await admin.from("user_roles").delete().eq("user_id", created.user.id);
        await admin.from("user_roles").insert({ user_id: created.user.id, role: "admin" });
      }
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update" || action === "updateSelf") {
      const { id, email, username, password, role } = body;
      const targetId = action === "updateSelf" ? userData.user.id : id;
      if (!targetId) {
        return new Response(JSON.stringify({ error: "ID obrigatório" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const isSelf = targetId === userData.user.id;
      const isAdmin = !!roleRow;
      // Non-admin can only edit self, and only username/password
      if (!isAdmin && !isSelf) {
        return new Response(JSON.stringify({ error: "Sem permissão" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Update auth user fields (email/password)
      const authUpdate: Record<string, unknown> = {};
      if (isAdmin && typeof email === "string" && email.trim()) authUpdate.email = email.trim().toLowerCase();
      if (typeof password === "string" && password.trim()) {
        if (password.trim().length < 6) {
          return new Response(JSON.stringify({ error: "Senha deve ter pelo menos 6 caracteres" }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        authUpdate.password = password.trim();
      }
      if (Object.keys(authUpdate).length > 0) {
        const { error: uErr } = await admin.auth.admin.updateUserById(targetId, authUpdate);
        if (uErr) {
          return new Response(JSON.stringify({ error: translate(uErr.message) }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      // Update profile username
      if (typeof username === "string" && username.trim()) {
        const { error: pErr } = await admin
          .from("profiles")
          .update({ username: username.trim() })
          .eq("id", targetId);
        if (pErr) {
          return new Response(JSON.stringify({ error: pErr.message }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      // Update role (admin only, and cannot demote self)
      if (isAdmin && (role === "admin" || role === "user")) {
        if (isSelf && role !== "admin") {
          return new Response(JSON.stringify({ error: "Você não pode alterar seu próprio perfil" }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        await admin.from("user_roles").delete().eq("user_id", targetId);
        await admin.from("user_roles").insert({ user_id: targetId, role });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete") {
      const { id } = body;
      if (!id) {
        return new Response(JSON.stringify({ error: "ID obrigatório" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (id === userData.user.id) {
        return new Response(JSON.stringify({ error: "Você não pode excluir a si mesmo" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Ação inválida" }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: translate((e as Error).message) }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});