import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ArrowLeft,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Eye,
  Filter,
  Hash,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Wallet,
  XCircle,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { isAdminUser } from "@/utils/admin";
import { notify } from "@/components/NotificationCenter";
import {
  createPayment,
  getPaymentById,
  getPayments,
  updatePayment,
} from "@/services/payment.service";
import {
  CURRENCY_OPTIONS,
  currencyLabelToCode,
  formatMethodLabel,
  getCurrencyName,
  methodLabelToCode,
  PAYMENT_METHOD_OPTIONS,
  PaymentCurrencyCode,
  PaymentDto,
  PaymentMethodCode,
  PaymentStatusCode,
} from "@/types/payment";
import { pickLocale, useTranslation } from "@/i18n";
import type { AppLocale } from "@/i18n/types";

export const Route = createFileRoute("/payments")({
  beforeLoad: () => {
    const { token, user } = useAuthStore.getState();
    if (!token || !user) {
      throw redirect({ to: "/login" });
    }
  },
  head: () => ({
    meta: [
      { title: pickLocale("Pagos — PyrosFit", "Payments — PyrosFit") },
      {
        name: "description",
        content: pickLocale(
          "Registro, consulta y gestión de pagos en PyrosFit.",
          "Register, view, and manage payments in PyrosFit."
        ),
      },
    ],
  }),
  component: PaymentsPage,
});

type SortField = "paymentDate" | "amount" | "status" | "id";
type SortOrder = "desc" | "asc";
type ManagementTab = "all" | "mine";

function isStatusApproved(status?: string | null) {
  const s = (status || "").toLowerCase();
  return s === "aprobado" || s === "approved";
}

function isStatusRejected(status?: string | null) {
  const s = (status || "").toLowerCase();
  return s === "rechazado" || s === "rejected";
}

function isStatusPending(status?: string | null) {
  const s = (status || "").toLowerCase();
  return s === "pendiente" || s === "pending";
}

function getStatusBadge(status: string, locale: AppLocale) {
  if (isStatusApproved(status)) {
    return (
      <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 gap-1">
        <CheckCircle2 className="h-3 w-3" />
        {pickLocale("Aprobado", "Approved", locale)}
      </Badge>
    );
  }
  if (isStatusRejected(status)) {
    return (
      <Badge className="bg-destructive/15 text-destructive border-destructive/30 gap-1">
        <XCircle className="h-3 w-3" />
        {pickLocale("Rechazado", "Rejected", locale)}
      </Badge>
    );
  }
  return (
    <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 gap-1">
      <Clock className="h-3 w-3" />
      {pickLocale("Pendiente", "Pending", locale)}
    </Badge>
  );
}

function formatAmount(amount: number, currency: string, locale: AppLocale) {
  const formatted = Number(amount || 0).toLocaleString(locale === "en" ? "en-US" : "es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${currency || ""}`.trim();
}

function formatDate(dateStr: string | null | undefined, locale: AppLocale) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(locale === "en" ? "en-US" : "es-VE", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

function PaymentsPage() {
  const { t, pick, locale } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const currentUserId = Number(user?.id || 0);
  const isAdmin = isAdminUser(user);

  const [activeTab, setActiveTab] = useState<ManagementTab>(isAdmin ? "all" : "mine");
  const [payments, setPayments] = useState<PaymentDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isLoading, setIsLoading] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [userIdFilter, setUserIdFilter] = useState<string>("");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");

  // Sorting
  const [sortField, setSortField] = useState<SortField>("paymentDate");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

  // Direct ID lookup result
  const [searchedPayment, setSearchedPayment] = useState<PaymentDto | null>(null);
  const [isSearchingById, setIsSearchingById] = useState(false);

  // Detail modal
  const [selectedPayment, setSelectedPayment] = useState<PaymentDto | null>(null);

  // Create payment modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newAmount, setNewAmount] = useState("");
  const [newCurrency, setNewCurrency] = useState<PaymentCurrencyCode>(2);
  const [newMethod, setNewMethod] = useState<PaymentMethodCode>(3);
  const [newPaymentDate, setNewPaymentDate] = useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [newReference, setNewReference] = useState("");
  const [newNotes, setNewNotes] = useState("");

  // Confirm / Reject status dialog
  const [statusActionTarget, setStatusActionTarget] = useState<{
    payment: PaymentDto;
    nextStatus: PaymentStatusCode;
  } | null>(null);
  const [actionNotes, setActionNotes] = useState("");
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const loadPayments = useCallback(async () => {
    setIsLoading(true);
    try {
      const effectiveUserId =
        !isAdmin || activeTab === "mine"
          ? currentUserId
          : userIdFilter.trim()
            ? Number(userIdFilter.trim())
            : undefined;

      const result = await getPayments({
        userId: effectiveUserId && effectiveUserId > 0 ? effectiveUserId : undefined,
        currency: currencyFilter !== "all" ? currencyFilter : undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        from: fromDate ? new Date(`${fromDate}T00:00:00Z`).toISOString() : undefined,
        to: toDate ? new Date(`${toDate}T23:59:59Z`).toISOString() : undefined,
        page,
        pageSize,
      });

      setPayments(result.items);
      setTotalCount(result.totalCount);
    } catch (error: any) {
      console.error("Error cargando pagos:", error);
      notify.error(
        pick("Error al cargar pagos", "Error loading payments"),
        error.response?.data?.message ||
          pick("No se pudieron obtener los pagos.", "Could not load payments.")
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    isAdmin,
    activeTab,
    currentUserId,
    userIdFilter,
    currencyFilter,
    statusFilter,
    fromDate,
    toDate,
    page,
    pageSize,
    pick,
  ]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleSearchById = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = searchQuery.trim().replace(/^#/, "");
    if (!cleaned || !/^\d+$/.test(cleaned)) {
      setSearchedPayment(null);
      return;
    }

    const idNum = Number(cleaned);
    setIsSearchingById(true);
    try {
      const payment = await getPaymentById(idNum);
      if (!isAdmin && payment.userId !== currentUserId) {
        notify.error(
          pick("Acceso restringido", "Restricted access"),
          pick("Este pago pertenece a otro usuario.", "This payment belongs to another user.")
        );
        setSearchedPayment(null);
        return;
      }
      setSearchedPayment(payment);
      setSelectedPayment(payment);
    } catch (error: any) {
      setSearchedPayment(null);
      notify.error(
        pick("Pago no encontrado", "Payment not found"),
        error.response?.data?.message ||
          pick(`No se encontró un pago con ID #${idNum}.`, `No payment found with ID #${idNum}.`)
      );
    } finally {
      setIsSearchingById(false);
    }
  };

  const filteredAndSortedPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, "");
    const filtered = q
      ? payments.filter(
          (p) =>
            String(p.id).includes(q) ||
            String(p.userId).includes(q) ||
            (p.reference || "").toLowerCase().includes(q) ||
            (p.notes || "").toLowerCase().includes(q) ||
            (p.paymentMethod || "").toLowerCase().includes(q) ||
            (p.currency || "").toLowerCase().includes(q)
        )
      : payments;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === "amount") {
        cmp = Number(a.amount) - Number(b.amount);
      } else if (sortField === "status") {
        cmp = (a.status || "").localeCompare(b.status || "");
      } else if (sortField === "id") {
        cmp = a.id - b.id;
      } else {
        cmp = new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime();
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });
  }, [payments, searchQuery, sortField, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const stats = useMemo(() => {
    const pending = payments.filter((p) => isStatusPending(p.status)).length;
    const approved = payments.filter((p) => isStatusApproved(p.status)).length;
    const rejected = payments.filter((p) => isStatusRejected(p.status)).length;
    return { pending, approved, rejected };
  }, [payments]);

  const activeFiltersCount = [
    currencyFilter !== "all",
    statusFilter !== "all",
    Boolean(fromDate),
    Boolean(toDate),
    Boolean(userIdFilter),
  ].filter(Boolean).length;

  const handleMethodChange = (val: string) => {
    const code = Number(val) as PaymentMethodCode;
    setNewMethod(code);
    if (code === 2) setNewCurrency(1); // Pago Móvil -> VES
    else if (code === 3 || code === 6) setNewCurrency(2); // Zelle / PayPal -> USD
    else if (code === 4) setNewCurrency(3); // Binance Pay -> USDT
    else if (code === 1 || code === 5) {
      if (newCurrency === 3) setNewCurrency(2); // Transferencia / Efectivo no usan USDT
    }
  };

  const handleCurrencyChange = (val: string) => {
    const code = Number(val) as PaymentCurrencyCode;
    setNewCurrency(code);
    if (code === 3 && newMethod !== 4 && newMethod !== 99) {
      setNewMethod(4); // USDT solo permite BinancePay u Otro
    } else if (code !== 1 && newMethod === 2) {
      setNewMethod(1); // Pago Móvil solo es válido en VES
    } else if (code !== 3 && newMethod === 4) {
      setNewMethod(1);
    }
  };

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsedAmount = Number(newAmount);
    if (!parsedAmount || parsedAmount <= 0) {
      notify.error(
        pick("Monto inválido", "Invalid amount"),
        pick("El monto del pago debe ser mayor a 0.", "Payment amount must be greater than 0.")
      );
      return;
    }

    if (newMethod !== 5 && !newReference.trim()) {
      notify.error(
        pick("Referencia requerida", "Reference required"),
        pick(
          "Ingresa el número de referencia bancaria o hash de la transacción.",
          "Enter the bank reference number or transaction hash."
        )
      );
      return;
    }

    if ((newCurrency === 3 || newMethod === 4) && newReference.trim().length < 18) {
      notify.error(
        pick("Referencia muy corta", "Reference too short"),
        pick(
          "Para USDT / Binance Pay la referencia o hash debe tener al menos 18 caracteres.",
          "For USDT / Binance Pay, the reference or hash must be at least 18 characters."
        )
      );
      return;
    }

    if (newMethod === 2 && newCurrency !== 1) {
      notify.error(
        pick("Moneda incompatible", "Incompatible currency"),
        pick(
          "Pago Móvil solo es válido en Bolívares (VES).",
          "Mobile Payment is only valid in Bolivars (VES)."
        )
      );
      return;
    }

    if (newCurrency === 3 && newMethod !== 4 && newMethod !== 99) {
      notify.error(
        pick("Método incompatible", "Incompatible method"),
        pick(
          "Los pagos en USDT solo aceptan Binance Pay u Otro como método.",
          "USDT payments only accept Binance Pay or Other as the method."
        )
      );
      return;
    }

    setIsCreating(true);
    try {
      const isoDate = newPaymentDate
        ? new Date(`${newPaymentDate}T12:00:00Z`).toISOString()
        : new Date().toISOString();

      await createPayment({
        userId: currentUserId,
        amount: parsedAmount,
        currency: newCurrency,
        paymentMethod: newMethod,
        paymentDate: isoDate,
        reference: newReference.trim() || "EFECTIVO",
        status: 1,
        notes: newNotes.trim() || null,
      });

      notify.success(
        pick("Pago registrado", "Payment registered"),
        pick(
          "Tu pago quedó en estado Pendiente hasta ser confirmado.",
          "Your payment is Pending until confirmed."
        )
      );
      setIsCreateOpen(false);
      setNewAmount("");
      setNewReference("");
      setNewNotes("");
      setPage(1);
      await loadPayments();
    } catch (error: any) {
      console.error("Error registrando pago:", error);
      notify.error(
        pick("No se pudo registrar", "Could not register payment"),
        error?.message ||
          error.response?.data?.message ||
          pick("Verifica los datos e intenta nuevamente.", "Check the details and try again.")
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleConfirmStatusUpdate = async () => {
    if (!statusActionTarget || !isAdmin) return;
    const { payment, nextStatus } = statusActionTarget;

    setIsUpdatingStatus(true);
    try {
      const updated = await updatePayment(payment.id, {
        userId: payment.userId,
        amount: payment.amount,
        currency: currencyLabelToCode(payment.currency),
        paymentMethod: methodLabelToCode(payment.paymentMethod),
        paymentDate: payment.paymentDate,
        reference: payment.reference ?? null,
        status: nextStatus,
        notes: actionNotes.trim() || payment.notes || null,
      });

      setPayments((prev) => prev.map((p) => (p.id === payment.id ? updated : p)));
      if (selectedPayment?.id === payment.id) {
        setSelectedPayment(updated);
      }
      if (searchedPayment?.id === payment.id) {
        setSearchedPayment(updated);
      }

      notify.success(
        nextStatus === 2
          ? pick("Pago aprobado", "Payment approved")
          : pick("Pago rechazado", "Payment rejected"),
        pick(
          `El pago #${payment.id} pasó a estado ${nextStatus === 2 ? "Aprobado" : "Rechazado"}.`,
          `Payment #${payment.id} is now ${nextStatus === 2 ? "Approved" : "Rejected"}.`
        )
      );
      setStatusActionTarget(null);
      setActionNotes("");
    } catch (error: any) {
      console.error("Error actualizando estado:", error);
      notify.error(
        pick("Error al actualizar", "Update error"),
        error.response?.data?.message ||
          pick("No se pudo actualizar el estado del pago.", "Could not update payment status.")
      );
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const isNumericQuery = /^\d+$/.test(searchQuery.trim().replace(/^#/, ""));

  return (
    <AppShell>
      <div className="space-y-4 sm:space-y-6 pb-8">
        {/* Mobile-First Top Bar */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/perfil/$userId"
              params={{ userId: String(currentUserId) }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors py-1"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{pick("Volver a mi perfil", "Back to my profile")}</span>
            </Link>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadPayments}
              disabled={isLoading}
              className="h-8 px-2.5 gap-1.5 cursor-pointer text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span className="hidden xs:inline">{pick("Actualizar", "Refresh")}</span>
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <Wallet className="h-5 w-5 text-emerald-400" />
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl tracking-wide text-foreground leading-none">
                  {isAdmin
                    ? pick("Gestión de Pagos", "Payments Management")
                    : pick("Mis Pagos", "My Payments")}
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                  {isAdmin
                    ? pick(
                        "Administra, confirma y consulta pagos.",
                        "Manage, confirm, and review payments."
                      )
                    : pick(
                        "Tu historial de pagos y nuevos comprobantes.",
                        "Your payment history and new receipts."
                      )}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="hero"
              onClick={() => setIsCreateOpen(true)}
              className="w-full sm:w-auto h-11 sm:h-10 gap-2 shadow-glow cursor-pointer font-semibold"
            >
              <Plus className="h-4 w-4" />
              <span>{pick("Registrar Pago", "Register Payment")}</span>
            </Button>
          </div>
        </div>

        {/* Admin Summary KPIs & Segmented Tabs */}
        {isAdmin && (
          <div className="space-y-3 sm:space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              <Card className="p-3.5 sm:p-4 bg-card/80 border-border">
                <p className="text-[10px] sm:text-xs text-muted-foreground uppercase tracking-wider">
                  {pick("Total registros", "Total records")}
                </p>
                <p className="font-display text-xl sm:text-2xl text-foreground mt-1">
                  {totalCount}
                </p>
              </Card>
              <Card className="p-3.5 sm:p-4 bg-card/80 border-amber-500/30">
                <p className="text-[10px] sm:text-xs text-amber-400 uppercase tracking-wider">
                  {pick("Pendientes", "Pending")}
                </p>
                <p className="font-display text-xl sm:text-2xl text-amber-400 mt-1">
                  {stats.pending}
                </p>
              </Card>
              <Card className="p-3.5 sm:p-4 bg-card/80 border-emerald-500/30">
                <p className="text-[10px] sm:text-xs text-emerald-400 uppercase tracking-wider">
                  {pick("Aprobados", "Approved")}
                </p>
                <p className="font-display text-xl sm:text-2xl text-emerald-400 mt-1">
                  {stats.approved}
                </p>
              </Card>
              <Card className="p-3.5 sm:p-4 bg-card/80 border-destructive/30">
                <p className="text-[10px] sm:text-xs text-destructive uppercase tracking-wider">
                  {pick("Rechazados", "Rejected")}
                </p>
                <p className="font-display text-xl sm:text-2xl text-destructive mt-1">
                  {stats.rejected}
                </p>
              </Card>
            </div>

            <div className="grid grid-cols-2 sm:inline-flex gap-1.5 p-1 rounded-xl bg-muted/30 border border-border">
              <Button
                type="button"
                variant={activeTab === "all" ? "hero" : "ghost"}
                size="sm"
                onClick={() => {
                  setActiveTab("all");
                  setPage(1);
                }}
                className="cursor-pointer h-9 text-xs sm:text-sm"
              >
                {pick("Gestión (Todos)", "Management (All)")}
              </Button>
              <Button
                type="button"
                variant={activeTab === "mine" ? "hero" : "ghost"}
                size="sm"
                onClick={() => {
                  setActiveTab("mine");
                  setPage(1);
                }}
                className="cursor-pointer h-9 text-xs sm:text-sm"
              >
                {pick("Mis Pagos", "My Payments")}
              </Button>
            </div>
          </div>
        )}

        {/* Mobile-First Search & Collapsible Filters */}
        <Card className="p-3.5 sm:p-4 bg-card/80 border-border space-y-3">
          <div className="flex gap-2">
            <form onSubmit={handleSearchById} className="flex-1 flex gap-2">
              <div className="relative flex-1">
                <Input
                  placeholder={pick(
                    "Buscar #ID, referencia o nota...",
                    "Search #ID, reference, or note..."
                  )}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-input/60 pl-9 h-10 text-sm"
                />
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {isNumericQuery && (
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={isSearchingById}
                  className="shrink-0 h-10 px-3 gap-1.5 cursor-pointer"
                >
                  <Hash className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {isSearchingById
                      ? pick("Buscando...", "Searching...")
                      : pick("Buscar ID", "Lookup ID")}
                  </span>
                </Button>
              )}
            </form>

            <Button
              type="button"
              variant={showMobileFilters || activeFiltersCount > 0 ? "secondary" : "outline"}
              onClick={() => setShowMobileFilters((v) => !v)}
              className="md:hidden h-10 px-3 gap-1.5 shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span className="text-xs">{pick("Filtros", "Filters")}</span>
              {activeFiltersCount > 0 && (
                <span className="h-4 min-w-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center">
                  {activeFiltersCount}
                </span>
              )}
            </Button>
          </div>

          <div
            className={`${
              showMobileFilters ? "grid" : "hidden md:grid"
            } grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2 pt-1`}
          >
            <Select
              value={currencyFilter}
              onValueChange={(v) => {
                setCurrencyFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full lg:w-[130px] h-10 md:h-9 bg-input/60 text-xs">
                <SelectValue placeholder={pick("Moneda", "Currency")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{pick("Todas monedas", "All currencies")}</SelectItem>
                <SelectItem value="VES">VES</SelectItem>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="USDT">USDT</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full lg:w-[140px] h-10 md:h-9 bg-input/60 text-xs">
                <SelectValue placeholder={pick("Estado", "Status")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{pick("Todos estados", "All statuses")}</SelectItem>
                <SelectItem value="Pendiente">{pick("Pendiente", "Pending")}</SelectItem>
                <SelectItem value="Aprobado">{pick("Aprobado", "Approved")}</SelectItem>
                <SelectItem value="Rechazado">{pick("Rechazado", "Rejected")}</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={`${sortField}:${sortOrder}`}
              onValueChange={(v) => {
                const [f, o] = v.split(":") as [SortField, SortOrder];
                setSortField(f);
                setSortOrder(o);
              }}
            >
              <SelectTrigger className="w-full lg:w-[180px] h-10 md:h-9 bg-input/60 text-xs">
                <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
                <SelectValue placeholder={pick("Ordenar", "Sort")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="paymentDate:desc">
                  {pick("Fecha (más reciente)", "Date (newest)")}
                </SelectItem>
                <SelectItem value="paymentDate:asc">
                  {pick("Fecha (más antigua)", "Date (oldest)")}
                </SelectItem>
                <SelectItem value="amount:desc">
                  {pick("Monto (mayor a menor)", "Amount (high to low)")}
                </SelectItem>
                <SelectItem value="amount:asc">
                  {pick("Monto (menor a mayor)", "Amount (low to high)")}
                </SelectItem>
                <SelectItem value="status:asc">
                  {pick("Estado (A-Z)", "Status (A-Z)")}
                </SelectItem>
                <SelectItem value="id:desc">
                  {pick("ID (mayor a menor)", "ID (high to low)")}
                </SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5 sm:col-span-2 lg:col-span-1">
              <Filter className="h-3.5 w-3.5 text-muted-foreground shrink-0 hidden sm:block" />
              <Input
                type="date"
                aria-label={pick("Desde", "From")}
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className="flex-1 lg:w-36 h-10 md:h-9 text-xs bg-input/60"
              />
              <span className="text-xs text-muted-foreground">{pick("a", "to")}</span>
              <Input
                type="date"
                aria-label={pick("Hasta", "To")}
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className="flex-1 lg:w-36 h-10 md:h-9 text-xs bg-input/60"
              />
            </div>

            {isAdmin && activeTab === "all" && (
              <Input
                type="number"
                placeholder={pick("Filtrar UserId...", "Filter UserId...")}
                value={userIdFilter}
                onChange={(e) => {
                  setUserIdFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full lg:w-32 h-10 md:h-9 text-xs bg-input/60"
              />
            )}

            {(activeFiltersCount > 0 || searchQuery) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setCurrencyFilter("all");
                  setStatusFilter("all");
                  setFromDate("");
                  setToDate("");
                  setUserIdFilter("");
                  setSearchedPayment(null);
                  setPage(1);
                }}
                className="h-9 text-xs text-muted-foreground hover:text-foreground cursor-pointer justify-start sm:justify-center"
              >
                {pick("Limpiar filtros", "Clear filters")}
              </Button>
            )}
          </div>
        </Card>

        {/* Payments Content */}
        {isLoading ? (
          <Card className="p-10 text-center text-sm text-muted-foreground bg-card/80">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" />
            {pick("Cargando historial de pagos...", "Loading payment history...")}
          </Card>
        ) : filteredAndSortedPayments.length === 0 ? (
          <Card className="p-8 sm:p-10 text-center space-y-3 bg-card/80">
            <Receipt className="h-10 w-10 text-muted-foreground/60 mx-auto" />
            <div className="space-y-1">
              <p className="font-medium text-foreground">
                {pick("No hay pagos para mostrar", "No payments to show")}
              </p>
              <p className="text-xs text-muted-foreground">
                {pick(
                  "Registra un nuevo pago o ajusta los filtros de búsqueda.",
                  "Register a new payment or adjust your search filters."
                )}
              </p>
            </div>
            <Button
              type="button"
              variant="hero"
              onClick={() => setIsCreateOpen(true)}
              className="w-full sm:w-auto gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{pick("Registrar primer pago", "Register first payment")}</span>
            </Button>
          </Card>
        ) : isAdmin && activeTab === "all" ? (
          <>
            {/* Mobile-First Touch Cards for Admin */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:hidden">
              {filteredAndSortedPayments.map((p) => {
                const isPending = isStatusPending(p.status);
                return (
                  <Card key={p.id} className="p-4 bg-card/80 border-border space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-xl text-foreground">
                          {formatAmount(p.amount, p.currency, locale)}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          #{p.id} • {pick("Usuario", "User")} #{p.userId} •{" "}
                          {formatMethodLabel(p.paymentMethod, locale)}
                        </p>
                      </div>
                      {getStatusBadge(p.status, locale)}
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/50">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDate(p.paymentDate, locale)}
                      </span>
                      <span className="font-mono text-[11px]">Ref: {p.reference || "—"}</span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {isPending && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setActionNotes("");
                              setStatusActionTarget({ payment: p, nextStatus: 2 });
                            }}
                            className="flex-1 h-9 text-xs text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/15 cursor-pointer"
                          >
                            {pick("Aprobar", "Approve")}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setActionNotes("");
                              setStatusActionTarget({ payment: p, nextStatus: 3 });
                            }}
                            className="flex-1 h-9 text-xs text-destructive border-destructive/40 hover:bg-destructive/15 cursor-pointer"
                          >
                            {pick("Rechazar", "Reject")}
                          </Button>
                        </>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelectedPayment(p)}
                        className={`${isPending ? "px-2.5" : "w-full"} h-9 text-xs gap-1 cursor-pointer`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{pick("Detalle", "Details")}</span>
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>

            {/* Desktop Table for Coach/Admin */}
            <Card className="hidden lg:block bg-card/80 border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-muted-foreground bg-muted/30 border-b border-border">
                    <tr>
                      <th className="px-4 py-3">ID</th>
                      <th className="px-4 py-3">{pick("Usuario", "User")}</th>
                      <th className="px-4 py-3">{pick("Monto", "Amount")}</th>
                      <th className="px-4 py-3">{pick("Método", "Method")}</th>
                      <th className="px-4 py-3">{pick("Referencia", "Reference")}</th>
                      <th className="px-4 py-3">{pick("Fecha", "Date")}</th>
                      <th className="px-4 py-3">{pick("Estado", "Status")}</th>
                      <th className="px-4 py-3 text-right">{pick("Acciones", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredAndSortedPayments.map((p) => {
                      const isPending = isStatusPending(p.status);
                      return (
                        <tr key={p.id} className="hover:bg-muted/20 transition-colors">
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                            #{p.id}
                          </td>
                          <td className="px-4 py-3 font-medium">
                            {pick("Usuario", "User")} #{p.userId}
                          </td>
                          <td className="px-4 py-3 font-semibold text-foreground">
                            {formatAmount(p.amount, p.currency, locale)}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {formatMethodLabel(p.paymentMethod, locale)}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs">{p.reference || "—"}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {formatDate(p.paymentDate, locale)}
                          </td>
                          <td className="px-4 py-3">{getStatusBadge(p.status, locale)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              {isPending && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setActionNotes("");
                                      setStatusActionTarget({ payment: p, nextStatus: 2 });
                                    }}
                                    className="h-7 px-2 text-xs text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/15 cursor-pointer"
                                  >
                                    {pick("Aprobar", "Approve")}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setActionNotes("");
                                      setStatusActionTarget({ payment: p, nextStatus: 3 });
                                    }}
                                    className="h-7 px-2 text-xs text-destructive border-destructive/40 hover:bg-destructive/15 cursor-pointer"
                                  >
                                    {pick("Rechazar", "Reject")}
                                  </Button>
                                </>
                              )}
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => setSelectedPayment(p)}
                                className="h-7 w-7 cursor-pointer"
                                title={pick("Ver detalle", "View details")}
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        ) : (
          /* Informal, Friendly Card History for Clients (and "Mis Pagos") */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredAndSortedPayments.map((p) => (
              <Card
                key={p.id}
                onClick={() => setSelectedPayment(p)}
                className="p-4 bg-card/80 border-border hover:border-primary/40 active:scale-[0.99] transition-all cursor-pointer space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-xl text-foreground">
                      {formatAmount(p.amount, p.currency, locale)}
                    </p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                      <CreditCard className="h-3.5 w-3.5 text-primary" />
                      <span>{formatMethodLabel(p.paymentMethod, locale)}</span>
                      <span>•</span>
                      <span className="font-mono">#{p.id}</span>
                    </p>
                  </div>
                  {getStatusBadge(p.status, locale)}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDate(p.paymentDate, locale)}
                  </span>
                  {p.reference && (
                    <span className="font-mono text-[11px] bg-muted/40 px-2 py-0.5 rounded">
                      Ref: {p.reference}
                    </span>
                  )}
                </div>

                {p.notes && (
                  <p className="text-xs text-muted-foreground/90 italic line-clamp-2">
                    “{p.notes}”
                  </p>
                )}
              </Card>
            ))}
          </div>
        )}

        {/* Mobile-First Pagination */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-1">
          <div className="flex items-center justify-between w-full sm:w-auto gap-3 text-xs text-muted-foreground">
            <span>
              {pick("Pág.", "Page")} <strong>{page}</strong> {pick("de", "of")}{" "}
              <strong>{totalPages}</strong> ({totalCount})
            </span>
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                setPageSize(Number(v));
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[95px] h-9 text-xs bg-input/60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">{pick("10 / pág", "10 / page")}</SelectItem>
                <SelectItem value="20">{pick("20 / pág", "20 / page")}</SelectItem>
                <SelectItem value="50">{pick("50 / pág", "50 / page")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 sm:flex w-full sm:w-auto items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-10 sm:h-9 gap-1 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>{pick("Anterior", "Previous")}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-10 sm:h-9 gap-1 cursor-pointer"
            >
              <span>{pick("Siguiente", "Next")}</span>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Register Payment Modal */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="border-border bg-card w-[calc(100%-1.5rem)] max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-emerald-400" />
              <span>{pick("Registrar nuevo pago", "Register new payment")}</span>
            </DialogTitle>
            <DialogDescription>
              {locale === "en" ? (
                <>
                  The payment will initially be recorded as <strong>Pending</strong> until it is
                  confirmed.
                </>
              ) : (
                <>
                  El pago se registrará inicialmente como <strong>Pendiente</strong> hasta que sea
                  confirmado.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreatePayment} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="paymentMethod">{pick("Método *", "Method *")}</Label>
                <Select value={String(newMethod)} onValueChange={handleMethodChange}>
                  <SelectTrigger id="paymentMethod" className="bg-input/60 h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHOD_OPTIONS.map((m) => (
                      <SelectItem key={m.value} value={String(m.value)}>
                        {formatMethodLabel(m.key, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="currency">{pick("Moneda *", "Currency *")}</Label>
                <Select
                  value={String(newCurrency)}
                  onValueChange={handleCurrencyChange}
                >
                  <SelectTrigger id="currency" className="bg-input/60 h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCY_OPTIONS.map((c) => (
                      <SelectItem key={c.value} value={String(c.value)}>
                        {getCurrencyName(c.value, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="amount">{pick("Monto *", "Amount *")}</Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  required
                  className="bg-input/60 h-10"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="paymentDate">{pick("Fecha del pago *", "Payment date *")}</Label>
                <Input
                  id="paymentDate"
                  type="date"
                  value={newPaymentDate}
                  onChange={(e) => setNewPaymentDate(e.target.value)}
                  required
                  className="bg-input/60 h-10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reference">
                {pick("Referencia / Hash", "Reference / Hash")}{" "}
                {newMethod === 5 ? pick("(opcional en efectivo)", "(optional for cash)") : "*"}
              </Label>
              <Input
                id="reference"
                type="text"
                placeholder={pick("Ej. 00123456 o TxID", "e.g. 00123456 or TxID")}
                value={newReference}
                onChange={(e) => setNewReference(e.target.value)}
                required={newMethod !== 5}
                className="bg-input/60 h-10"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notes">{pick("Notas (opcional)", "Notes (optional)")}</Label>
              <Textarea
                id="notes"
                rows={2}
                placeholder={pick("Ej. Mensualidad de noviembre...", "e.g. November membership...")}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                className="bg-input/60 resize-none"
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                disabled={isCreating}
                className="h-10"
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                variant="hero"
                disabled={isCreating}
                className="h-10 cursor-pointer"
              >
                {isCreating
                  ? pick("Registrando...", "Registering...")
                  : pick("Registrar Pago", "Register Payment")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Payment Detail Modal */}
      <Dialog
        open={Boolean(selectedPayment)}
        onOpenChange={(open) => !open && setSelectedPayment(null)}
      >
        <DialogContent className="border-border bg-card w-[calc(100%-1.5rem)] max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
          {selectedPayment && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center justify-between gap-2 pr-6">
                  <span>
                    {pick(
                      `Detalle del Pago #${selectedPayment.id}`,
                      `Payment Details #${selectedPayment.id}`
                    )}
                  </span>
                  {getStatusBadge(selectedPayment.status, locale)}
                </DialogTitle>
                <DialogDescription>
                  {pick("Registrado el", "Registered on")}{" "}
                  {formatDate(selectedPayment.createdAt, locale)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-sm">
                <div className="p-3 rounded-xl bg-muted/30 border border-border flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("Monto", "Amount")}</span>
                  <span className="font-display text-xl text-foreground">
                    {formatAmount(selectedPayment.amount, selectedPayment.currency, locale)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-muted/20">
                    <p className="text-muted-foreground">{pick("Método", "Method")}</p>
                    <p className="font-medium mt-0.5">
                      {formatMethodLabel(selectedPayment.paymentMethod, locale)}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-muted/20">
                    <p className="text-muted-foreground">{pick("Fecha de pago", "Payment date")}</p>
                    <p className="font-medium mt-0.5">
                      {formatDate(selectedPayment.paymentDate, locale)}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-muted/20">
                    <p className="text-muted-foreground">{pick("Referencia", "Reference")}</p>
                    <p className="font-mono mt-0.5">{selectedPayment.reference || "—"}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-muted/20">
                    <p className="text-muted-foreground">{pick("Usuario", "User")}</p>
                    <p className="font-medium mt-0.5">#{selectedPayment.userId}</p>
                  </div>
                </div>

                {selectedPayment.notes && (
                  <div className="p-2.5 rounded-lg bg-muted/20 text-xs">
                    <p className="text-muted-foreground mb-1">{pick("Notas", "Notes")}</p>
                    <p>{selectedPayment.notes}</p>
                  </div>
                )}

                {selectedPayment.receiptUrl && (
                  <a
                    href={selectedPayment.receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    {pick("Ver comprobante adjunto", "View attached receipt")}
                  </a>
                )}
              </div>

              {isAdmin && isStatusPending(selectedPayment.status) && (
                <DialogFooter className="gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      setActionNotes("");
                      setStatusActionTarget({ payment: selectedPayment, nextStatus: 3 });
                    }}
                    className="h-10 cursor-pointer"
                  >
                    {pick("Rechazar", "Reject")}
                  </Button>
                  <Button
                    type="button"
                    variant="hero"
                    onClick={() => {
                      setActionNotes("");
                      setStatusActionTarget({ payment: selectedPayment, nextStatus: 2 });
                    }}
                    className="h-10 cursor-pointer"
                  >
                    {pick("Aprobar pago", "Approve payment")}
                  </Button>
                </DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm Approve/Reject Dialog */}
      <AlertDialog
        open={Boolean(statusActionTarget)}
        onOpenChange={(open) => !open && setStatusActionTarget(null)}
      >
        <AlertDialogContent className="border-border bg-card w-[calc(100%-1.5rem)] max-w-md rounded-2xl">
          {statusActionTarget && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {statusActionTarget.nextStatus === 2
                    ? pick(
                        `¿Confirmar aprobación del pago #${statusActionTarget.payment.id}?`,
                        `Confirm approval of payment #${statusActionTarget.payment.id}?`
                      )
                    : pick(
                        `¿Rechazar el pago #${statusActionTarget.payment.id}?`,
                        `Reject payment #${statusActionTarget.payment.id}?`
                      )}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {pick("Monto:", "Amount:")}{" "}
                  <strong>
                    {formatAmount(
                      statusActionTarget.payment.amount,
                      statusActionTarget.payment.currency,
                      locale
                    )}
                  </strong>{" "}
                  • Ref: <strong>{statusActionTarget.payment.reference || "—"}</strong>
                </AlertDialogDescription>
              </AlertDialogHeader>

              <div className="space-y-1.5">
                <Label htmlFor="actionNotes" className="text-xs">
                  {pick(
                    "Nota de confirmación / motivo (opcional)",
                    "Confirmation note / reason (optional)"
                  )}
                </Label>
                <Textarea
                  id="actionNotes"
                  rows={2}
                  placeholder={pick("Agregar observación...", "Add a note...")}
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  className="bg-input/60 resize-none"
                />
              </div>

              <AlertDialogFooter>
                <AlertDialogCancel disabled={isUpdatingStatus} className="h-10">
                  {t("common.cancel")}
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleConfirmStatusUpdate}
                  disabled={isUpdatingStatus}
                  className={
                    statusActionTarget.nextStatus === 2
                      ? "h-10 bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                      : "h-10 bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
                  }
                >
                  {isUpdatingStatus
                    ? pick("Actualizando...", "Updating...")
                    : statusActionTarget.nextStatus === 2
                      ? pick("Sí, aprobar", "Yes, approve")
                      : pick("Sí, rechazar", "Yes, reject")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
