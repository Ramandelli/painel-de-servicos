import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ArrowLeft, Plus, Trash2, Shield, User as UserIcon, Loader2, Pencil } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { format, parseISO } from 'date-fns';

interface UserRecord {
  id: string;
  email: string;
  username: string;
  role: string;
  createdAt: string;
}

const UserManagement = () => {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<string>('user');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [creating, setCreating] = useState(false);

  // Edit user state
  const [editUser, setEditUser] = useState<UserRecord | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editRole, setEditRole] = useState<string>('user');
  const [saving, setSaving] = useState(false);

  const openEdit = (u: UserRecord) => {
    setEditUser(u);
    setEditEmail(u.email);
    setEditUsername(u.username);
    setEditPassword('');
    setEditRole(u.role);
  };

  const handleEditSave = async () => {
    if (!editUser) return;
    if (!editEmail.trim()) { toast.error('E-mail obrigatório'); return; }
    if (editPassword && editPassword.length < 6) { toast.error('Senha deve ter pelo menos 6 caracteres'); return; }
    setSaving(true);
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'update',
        id: editUser.id,
        email: editEmail.trim().toLowerCase(),
        username: editUsername.trim(),
        password: editPassword || undefined,
        role: editRole,
      },
    });
    setSaving(false);
    if (error || data?.error) { toast.error(data?.error || error?.message || 'Erro ao salvar'); return; }
    toast.success('Usuário atualizado');
    setEditUser(null);
    loadUsers();
  };

  const loadUsers = useCallback(async () => {
    setLoadingList(true);
    const { data, error } = await supabase.functions.invoke('admin-users', { body: { action: 'list' } });
    setLoadingList(false);
    if (error) { toast.error(error.message); return; }
    setUsers(data?.users ?? []);
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      navigate('/admin', { replace: true });
      return;
    }
    loadUsers();
  }, [isAdmin, navigate, loadUsers]);

  const handleCreate = async () => {
    if (!email.trim() || !password.trim()) {
      toast.error('Preencha e-mail e senha');
      return;
    }
    if (password.trim().length < 6) {
      toast.error('A senha deve ter pelo menos 6 caracteres');
      return;
    }
    setCreating(true);
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'create',
        email: email.trim().toLowerCase(),
        password: password.trim(),
        username: (username.trim() || email.trim().split('@')[0]).toLowerCase(),
        role,
      },
    });
    setCreating(false);
    if (error || data?.error) { toast.error(data?.error || error?.message || 'Erro ao criar usuário'); return; }
    toast.success('Usuário criado');
    setEmail(''); setUsername(''); setPassword(''); setRole('user');
    loadUsers();
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    if (deleteId === user?.id) {
      toast.error('Você não pode excluir seu próprio usuário');
      setDeleteId(null);
      return;
    }
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: { action: 'delete', id: deleteId },
    });
    if (error || data?.error) { toast.error(data?.error || error?.message || 'Erro ao excluir'); return; }
    toast.success('Usuário excluído');
    setDeleteId(null);
    loadUsers();
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border px-6 py-4 card-shadow">
        <div className="flex items-center gap-4 max-w-[1200px] mx-auto">
          <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold text-foreground">Gerenciamento de Usuários</h1>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto p-6 space-y-6">
        {/* Create user form */}
        <Card className="card-shadow">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="h-4 w-4" /> Novo Usuário
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 items-end">
              <div className="space-y-2">
                <Label>E-mail</Label>
                <Input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="usuario@exemplo.com"
                />
              </div>
              <div className="space-y-2">
                <Label>Nome de exibição</Label>
                <Input
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder="Opcional"
                />
              </div>
              <div className="space-y-2">
                <Label>Senha</Label>
                <Input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                />
              </div>
              <div className="space-y-2">
                <Label>Perfil</Label>
                <Select value={role} onValueChange={setRole}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Administrador</SelectItem>
                    <SelectItem value="user">Usuário</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={handleCreate} disabled={creating}>
                {creating && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Criar Usuário
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Users list */}
        <Card className="card-shadow">
          <CardHeader>
            <CardTitle className="text-base">Usuários Cadastrados</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {loadingList && <div className="px-6 py-3 text-sm text-muted-foreground">Carregando...</div>}
            <div className="max-h-[calc(100vh-320px)] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Nome</TableHead>
                  <TableHead>Perfil</TableHead>
                  <TableHead>Criado em</TableHead>
                  <TableHead className="w-[80px]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map(u => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.email}</TableCell>
                    <TableCell>{u.username}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 text-sm">
                        {u.role === 'admin' ? (
                          <><Shield className="h-3.5 w-3.5 text-amber-600" /> Administrador</>
                        ) : (
                          <><UserIcon className="h-3.5 w-3.5 text-muted-foreground" /> Usuário</>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {u.createdAt ? format(parseISO(u.createdAt), 'dd/MM/yyyy HH:mm') : '—'}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(u)} title="Editar">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {u.id !== user?.id && (
                          <Button variant="ghost" size="icon" onClick={() => setDeleteId(u.id)} title="Excluir">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {users.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      Nenhum usuário cadastrado
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>
      </main>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir usuário?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O usuário será removido permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit user dialog */}
      <Dialog open={!!editUser} onOpenChange={(o) => !o && setEditUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar usuário</DialogTitle>
            <DialogDescription>Altere os dados do usuário selecionado.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>E-mail</Label>
              <Input type="email" value={editEmail} onChange={e => setEditEmail(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Nome de exibição</Label>
              <Input value={editUsername} onChange={e => setEditUsername(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Nova senha (opcional)</Label>
              <Input type="password" value={editPassword} onChange={e => setEditPassword(e.target.value)} placeholder="Deixe em branco para não alterar" />
            </div>
            <div className="space-y-2">
              <Label>Perfil</Label>
              <Select value={editRole} onValueChange={setEditRole} disabled={editUser?.id === user?.id}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Administrador</SelectItem>
                  <SelectItem value="user">Usuário</SelectItem>
                </SelectContent>
              </Select>
              {editUser?.id === user?.id && (
                <p className="text-xs text-muted-foreground">Você não pode alterar seu próprio perfil.</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditUser(null)}>Cancelar</Button>
            <Button onClick={handleEditSave} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UserManagement;
