"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Calendar,
  Clock,
  Search,
  LogOut,
  AlertTriangle,
  Phone,
  Mail,
  GraduationCap,
  Briefcase,
  ArrowRight,
  Sparkles,
  Bookmark,
  Layers,
  Laptop,
  CheckCircle2,
  AlertCircle,
  MapPin,
  X,
  Filter,
  Download,
  FileText,
} from "lucide-react";
import {
  getStoredReaderSession,
  clearReaderSession,
  ReaderSession,
} from "@/services/reader-auth-service";
import {
  getLoans,
  Loan,
  getReservations,
  Reservation,
  getReaderByEmail,
  Reader,
  isReaderPending,
  isReaderBlocked,
} from "@/services/circulation-service";
import {
  CatalogBook,
  fetchFirebaseCatalogBooks,
  filterCatalogBooks,
} from "@/services/firebase-catalog-service";
import {
  DigitalResource,
  getDigitalResources,
  downloadDigitalResource,
} from "@/services/digital-library-service";
import { DocumentPreviewModal } from "@/components/digital/document-preview-modal";

function ReaderPortalContent() {
  const router = useRouter();

  // Independent Reader Session state (Requirement 1)
  const [reader, setReader] = useState<ReaderSession | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const [loans, setLoans] = useState<Loan[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [readerRecord, setReaderRecord] = useState<Reader | null>(null);

  // Real-time Firebase Catalog state (Requirement 3)
  const [catalogBooks, setCatalogBooks] = useState<CatalogBook[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  // Real-time Digital Library state
  const [digitalResources, setDigitalResources] = useState<DigitalResource[]>([]);
  const [isDigitalLoading, setIsDigitalLoading] = useState(true);
  const [previewResource, setPreviewResource] = useState<DigitalResource | null>(null);

  const fetchDigital = () => {
    setIsDigitalLoading(true);
    getDigitalResources()
      .then((data) => setDigitalResources(data))
      .catch((err) => console.error("Digital resources fetch error:", err))
      .finally(() => setIsDigitalLoading(false));
  };

  useEffect(() => {
    fetchDigital();
    const handleUpdate = () => fetchDigital();
    window.addEventListener("libra-data-updated", handleUpdate);
    return () => window.removeEventListener("libra-data-updated", handleUpdate);
  }, []);

  const handleDownloadDigital = async (res: DigitalResource) => {
    await downloadDigitalResource(res);
    fetchDigital();
  };

  // Auth verification: strictly isolated from Firebase Auth
  useEffect(() => {
    const session = getStoredReaderSession();
    if (!session) {
      router.push("/auth/login");
    } else {
      setReader(session);
    }
    setIsAuthLoading(false);
  }, [router]);

  // Fetch reader loans & reservations
  useEffect(() => {
    if (reader?.email) {
      const email = reader.email;
      Promise.all([
        getLoans().catch(() => []),
        getReservations().catch(() => []),
        getReaderByEmail(email).catch(() => null),
      ]).then(([allLoans, allReservations, readerData]) => {
        if (readerData) {
          setReaderRecord(readerData);
        }

        // Filter loans for this reader
        const myLoans = allLoans.filter((l) => {
          const matchesEmail = email && l.readerName.toLowerCase().includes(email.toLowerCase());
          const matchesId = readerData && l.readerId === readerData.id;
          const matchesTicket =
            (readerData?.ticketNumber || reader.ticketNumber) &&
            l.readerTicket === (readerData?.ticketNumber || reader.ticketNumber);
          const matchesName =
            reader.firstName && l.readerName.toLowerCase().includes(reader.firstName.toLowerCase());
          return matchesEmail || matchesId || matchesTicket || matchesName;
        });
        setLoans(myLoans);

        // Filter reservations for this reader
        const myReservations = allReservations.filter((r) => {
          const matchesEmail = email && r.readerName.toLowerCase().includes(email.toLowerCase());
          const matchesId = readerData && r.readerId === readerData.id;
          const matchesTicket =
            (readerData?.ticketNumber || reader.ticketNumber) &&
            r.readerTicket === (readerData?.ticketNumber || reader.ticketNumber);
          const matchesName =
            reader.firstName && r.readerName.toLowerCase().includes(reader.firstName.toLowerCase());
          return matchesEmail || matchesId || matchesTicket || matchesName;
        });
        setReservations(myReservations);
      });
    }
  }, [reader]);

  // Fetch real-time Firebase Catalog directly
  useEffect(() => {
    fetchFirebaseCatalogBooks()
      .then((data) => setCatalogBooks(data))
      .catch((err) => console.error("Firebase catalog error:", err))
      .finally(() => setIsCatalogLoading(false));
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    catalogBooks.forEach((b) => {
      if (b.category) set.add(b.category);
    });
    return ["all", ...Array.from(set)];
  }, [catalogBooks]);

  const filteredCatalog = useMemo(() => {
    return filterCatalogBooks(catalogBooks, catalogQuery, selectedCategory, onlyAvailable);
  }, [catalogBooks, catalogQuery, selectedCategory, onlyAvailable]);

  // Isolated Reader Logout: clears only reader session and redirects to /auth/login
  // NEVER signs out Firebase Auth so Admin session is not overwritten! (Requirement 1)
  const handleLogout = () => {
    clearReaderSession();
    fetch("/api/auth/reader/logout", { method: "POST" }).catch(() => null);
    router.push("/auth/login");
  };

  if (isAuthLoading || !reader) {
    return (
      <div className="min-h-screen bg-[#F7F5FC] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-violet-700 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium text-slate-500">Məlumatlar yüklənir...</p>
        </div>
      </div>
    );
  }

  // Derive reader status & ticket number
  const currentStatus = readerRecord?.status || reader.status || "pending";
  const isPending = isReaderPending(currentStatus);
  const isBlocked = isReaderBlocked(currentStatus);
  const ticketNumber = readerRecord?.ticketNumber || reader.ticketNumber || "OX-1045";
  const department =
    readerRecord?.department ||
    reader.department ||
    (reader.category === "Müəllim" ? "Kafedra" : "Tələbə qrupu");

  const activeLoans = loans.filter((l) => l.status === "Aktiv" || l.status === "Gecikib");
  const readerCategory = reader.category === "Müəllim" ? "Müəllim" : "Tələbə";
  const fullName = `${reader.firstName} ${reader.lastName}`.trim() || "Oxucu";

  return (
    <div className="min-h-screen bg-[#F7F5FC] flex flex-col selection:bg-violet-700 selection:text-white">
      {/* Top Navigation - Reader Portal Header */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-[#E4E0F0] px-3 sm:px-8 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white border border-[#E4E0F0] p-1 flex items-center justify-center shadow-xs flex-shrink-0">
            <img
              src="/ldptm-logo.png"
              alt="LDPTM Loqo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <span className="text-sm sm:text-base font-bold text-slate-900 leading-none block truncate">
              LDPTM elektron kitabxanası
            </span>
            <span className="text-[10px] sm:text-[11px] text-violet-700 font-medium leading-tight block truncate">Oxucu Şəxsi Portalı</span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          <div className="hidden sm:flex flex-col text-right">
            <span className="text-xs font-bold text-slate-800">{fullName}</span>
            <span className="text-[10px] text-violet-700 font-semibold font-mono">
              Bilet: {ticketNumber}
            </span>
          </div>
          {/* Isolated Reader Logout (Requirement 1) */}
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Çıxış</span>
          </button>
        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
        {/* Pending Approval Notice Banner */}
        {isPending && (
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/90 text-amber-950 text-xs sm:text-sm flex items-start gap-3.5 shadow-sm animate-in fade-in duration-200">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-700 flex-shrink-0 mt-0.5">
              <Clock className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="font-bold text-sm text-amber-950">Hesabınız ilkin təsdiq gözləyir</span>
                <span className="px-2 py-0.5 rounded-md bg-amber-200/70 text-amber-900 text-[10px] font-bold">
                  Təsdiq gözləyir
                </span>
              </div>
              <p className="text-amber-800 leading-relaxed">
                Hesabınız ilkin təsdiq gözləyir. Fiziki kitab götürmək üçün kitabxanaya yaxınlaşın.
              </p>
            </div>
          </div>
        )}

        {/* Reader Profile Card */}
        <div className="bg-white rounded-3xl border border-[#E4E0F0] border-t-2 border-violet-800 shadow-sm p-4 sm:p-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-bl from-violet-50 via-purple-50/40 to-transparent rounded-bl-full pointer-events-none -z-0" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-start justify-between gap-5 sm:gap-6">
            <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-5 flex-1 min-w-0">
              <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-[#2E1065] to-violet-700 text-white flex items-center justify-center font-black text-lg sm:text-2xl shadow-md ring-4 ring-violet-50 flex-shrink-0">
                {reader.firstName?.[0] || "O"}
                {reader.lastName?.[0] || "X"}
              </div>

              <div className="space-y-3 flex-1 min-w-0 w-full">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    {/* Role / Category Badge */}
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-violet-50 text-violet-800 border border-violet-200/80">
                      {readerCategory === "Müəllim" ? (
                        <Briefcase className="w-3.5 h-3.5" />
                      ) : (
                        <GraduationCap className="w-3.5 h-3.5" />
                      )}
                      <span>Status: {readerCategory}</span>
                    </span>

                    {/* Account Status Badge: Təsdiq gözləyir vs Aktiv vs Bloklanıb */}
                    {isPending ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        <Clock className="w-3 h-3" />
                        <span>Təsdiq gözləyir</span>
                      </span>
                    ) : isBlocked ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        <AlertCircle className="w-3 h-3" />
                        <span>Bloklanıb</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Aktiv</span>
                      </span>
                    )}

                    {/* Ticket Number Badge */}
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                      <span>Bilet №: {ticketNumber}</span>
                    </span>
                  </div>

                  <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight break-words">
                    Xoş gəlmisiniz, {fullName}
                  </h1>
                </div>

                {/* Structured Profile Fields: Ad, Soyad, Bilet №, Qrup/Şöbə, E-poçt */}
                <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div className="bg-[#F7F5FC] rounded-xl p-2.5 border border-[#E4E0F0] min-w-0">
                    <span className="text-slate-400 block text-[11px] font-medium">Oxucu Bileti:</span>
                    <span className="font-bold text-violet-800 text-sm font-mono">{ticketNumber}</span>
                  </div>
                  <div className="bg-[#F7F5FC] rounded-xl p-2.5 border border-[#E4E0F0] min-w-0">
                    <span className="text-slate-400 block text-[11px] font-medium">Qrup / Şöbə:</span>
                    <span className="font-bold text-slate-800 text-xs truncate block" title={department}>
                      {department || "—"}
                    </span>
                  </div>
                  <div className="bg-[#F7F5FC] rounded-xl p-2.5 border border-[#E4E0F0] min-w-0">
                    <span className="text-slate-400 block text-[11px] font-medium">Telefon:</span>
                    <span className="font-bold text-slate-800 text-xs truncate block">
                      {reader.phone || readerRecord?.phone || "—"}
                    </span>
                  </div>
                  <div className="bg-[#F7F5FC] rounded-xl p-2.5 border border-[#E4E0F0] min-w-0">
                    <span className="text-slate-400 block text-[11px] font-medium">E-poçt ünvanı:</span>
                    <span className="font-medium text-slate-700 text-xs truncate block" title={reader.email}>
                      {reader.email || "—"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Action Button -> Links to /portal/kataloq (Requirement 3) */}
            <div className="flex flex-wrap gap-2.5 flex-shrink-0 w-full md:w-auto">
              <Link
                href="/portal/kataloq"
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-violet-700 hover:bg-violet-800 shadow-sm shadow-violet-900/20 transition-all cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>Kitab Fondunu Axtar</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Quick Access Cards: Electronic Catalog & Digital Library */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          <Link
            href="/portal/kataloq"
            className="p-6 rounded-3xl bg-white border border-[#E4E0F0] border-t-2 border-violet-800 hover:border-violet-400 hover:shadow-md transition-all group flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-700 mb-4 group-hover:scale-105 transition-transform">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 group-hover:text-violet-700 transition-colors">
                Elektron Kataloq və Kitab Fondu
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-2 leading-relaxed">
                Mərkəzin zəngin kitabxana fondunda olan dərslik və nəşrləri axtarın, rəf yerlərini və mövcudluq sayını öyrənin.
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-slate-100 flex items-center gap-1 text-xs font-bold text-violet-700 group-hover:translate-x-1 transition-transform">
              <span>Kataloqa keçid et</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>

          <a
            href="#elektron-kitabxana"
            className="p-6 rounded-3xl bg-white border border-[#E4E0F0] border-t-2 border-violet-800 hover:border-violet-400 hover:shadow-md transition-all group flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-700 mb-4 group-hover:scale-105 transition-transform">
                <Laptop className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 group-hover:text-violet-700 transition-colors">
                Rəqəmsal Kitabxana və Resurslar
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-2 leading-relaxed">
                Elektron dərsliklər, metodiki vəsaitlər və PDF/Word formatında olan rəqəmsal materialları onlayn oxuyun və orijinal formatda yükləyin.
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-slate-100 flex items-center gap-1 text-xs font-bold text-violet-700 group-hover:translate-x-1 transition-transform">
              <span>Rəqəmsal fonda bax</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </a>
        </div>

        {/* ================= REAL-TIME FIREBASE CATALOG SEARCH SECTION (Requirement 3) ================= */}
        <div id="fond-axtarisi" className="bg-white rounded-3xl border border-[#E4E0F0] border-t-2 border-violet-800 shadow-sm p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Kitab Fondunun Real-Vaxt Axtarışı
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Kitabxana bazasından birbaşa mövcudluq statusu və rəf məlumatları
              </p>
            </div>

            <Link
              href="/portal/kataloq"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-violet-700 hover:bg-violet-50 border border-violet-200 transition-colors self-start sm:self-auto"
            >
              <span>Geniş Kataloq</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Search Inputs & Filter Pills */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder=""
                value={catalogQuery}
                onChange={(e) => setCatalogQuery(e.target.value)}
                className="w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm bg-[#F7F5FC] border border-[#E4E0F0] rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-700 focus:bg-white transition-all font-medium"
              />
              {catalogQuery && (
                <button
                  onClick={() => setCatalogQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                      selectedCategory === cat
                        ? "bg-violet-700 text-white shadow-2xs font-bold"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {cat === "all" ? "Bütün" : cat}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-600 select-none flex-shrink-0">
                <input
                  type="checkbox"
                  checked={onlyAvailable}
                  onChange={(e) => setOnlyAvailable(e.target.checked)}
                  className="w-3.5 h-3.5 text-violet-700 rounded border-slate-300 focus:ring-violet-500"
                />
                <span>Yalnız fondda olanlar</span>
              </label>
            </div>
          </div>

          {/* Catalog Cards Grid */}
          {isCatalogLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2">
              <div className="w-7 h-7 border-3 border-violet-700 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-slate-400 font-medium">Kitablar gətirilir...</p>
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="py-10 text-center bg-[#F7F5FC] rounded-2xl border border-dashed border-[#E4E0F0] p-6">
              <p className="text-xs text-slate-500 font-semibold">Axtarışa uyğun kitab tapılmadı</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredCatalog.slice(0, 6).map((book) => {
                const isAvailable = book.availableCount > 0;
                return (
                  <div
                    key={book.id}
                    className="p-4 rounded-2xl border border-[#E4E0F0] bg-white hover:border-violet-400 hover:shadow-sm transition-all flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 text-violet-800 border border-violet-200/60 truncate max-w-[130px]">
                          {book.category}
                        </span>

                        {/* Real-time Firebase Availability Badge (Requirement 3) */}
                        {isAvailable ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex-shrink-0">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Fondda var ({book.availableCount} nüsxə)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 flex-shrink-0">
                            <AlertCircle className="w-3 h-3 text-rose-600" />
                            <span>Hazırda fondda yoxdur</span>
                          </span>
                        )}
                      </div>

                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                          {book.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                          {book.author}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1 text-slate-700 font-medium">
                        <MapPin className="w-3 h-3 text-violet-700" />
                        <span className="truncate max-w-[120px]">{book.shelfLocation || book.initialShelf}</span>
                      </span>

                      <span className="font-mono text-slate-400 text-[10px]">
                        {book.year}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filteredCatalog.length > 6 && (
            <div className="text-center pt-2">
              <Link
                href="/portal/kataloq"
                className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 hover:text-violet-900"
              >
                <span>Bütün fonda bax ({filteredCatalog.length} kitab)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* ================= REAL-TIME E-LIBRARY DIGITAL RESOURCES SECTION ================= */}
        <div id="elektron-kitabxana" className="bg-white rounded-3xl border border-[#E4E0F0] border-t-2 border-violet-800 shadow-sm p-4 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center">
                  <Laptop className="w-4 h-4" />
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Elektron Kitabxana və Tədris Resursları
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Mərkəzin tədris fondundakı elektron dərslikləri, PDF və metodiki vəsaitləri orijinal formatda yükləyin və oxuyun
              </p>
            </div>

            <span className="px-3 py-1 rounded-full text-xs font-bold bg-violet-50 text-violet-800 border border-violet-200 self-start sm:self-auto">
              {digitalResources.length} elektron vəsait
            </span>
          </div>

          {isDigitalLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2">
              <div className="w-7 h-7 border-3 border-violet-700 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-slate-400 font-medium">Elektron resurslar gətirilir...</p>
            </div>
          ) : digitalResources.length === 0 ? (
            <div className="py-10 text-center bg-[#F7F5FC] rounded-2xl border border-dashed border-[#E4E0F0] p-6">
              <div className="w-12 h-12 rounded-2xl bg-white border border-[#E4E0F0] flex items-center justify-center text-slate-400 mx-auto mb-3">
                <Laptop className="w-6 h-6 text-violet-700" />
              </div>
              <h4 className="text-sm font-bold text-slate-800">Hazırda elektron kitabxanaya vəsait əlavə edilməyib</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Kitabxanaçı tərəfindən elektron dərsliklər və vəsaitlər yükləndikdə burada dərhal əks olunacaqdır.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {digitalResources.map((res) => {
                const isPdf = res.format?.toUpperCase() === "PDF";
                const isWord = ["DOC", "DOCX"].includes(res.format?.toUpperCase());
                return (
                  <div
                    key={res.id}
                    className="p-5 rounded-2xl border border-[#E4E0F0] bg-white hover:border-violet-300 hover:shadow-sm transition-all flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold font-mono tracking-wider ${
                            isPdf
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : isWord
                              ? "bg-blue-50 text-blue-700 border border-blue-200"
                              : "bg-violet-50 text-violet-800 border border-violet-200"
                          }`}
                        >
                          {res.format} • {res.fileSize}
                        </span>

                        <span className="text-[10px] text-slate-500 font-medium font-mono">
                          {res.downloadCount ?? res.downloadsCount ?? 0} yükləmə
                        </span>
                      </div>

                      <div>
                        <h4 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                          {res.title}
                        </h4>
                        <p className="text-xs text-slate-500 font-medium truncate mt-0.5">
                          {res.author}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                          {res.category}
                        </span>
                        {(res.originalFileName || res.fileName) && (
                          <span className="text-[10px] text-slate-400 font-mono truncate max-w-[140px]" title={res.originalFileName || res.fileName}>
                            {res.originalFileName || res.fileName}
                          </span>
                        )}
                      </div>

                      {res.description && (
                        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                          {res.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <button
                        onClick={() => setPreviewResource(res)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span>Oxu / Baxış</span>
                      </button>

                      <button
                        onClick={() => handleDownloadDigital(res)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-violet-700 hover:bg-violet-800 active:bg-violet-900 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
                        title="Faylı orijinal formatda cihazınıza endirin"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Yüklə</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* My Borrowed Books Section */}
        <div className="bg-white rounded-3xl border border-[#E4E0F0] border-t-2 border-violet-800 shadow-sm p-4 sm:p-8">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Məndə Olan Kitablar</h2>
              <p className="text-xs text-slate-500">Hazırda oxuduğunuz və təhvil verilməli olan kitablar</p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-violet-50 text-violet-800 border border-violet-200">
              {activeLoans.length} aktiv kitab
            </span>
          </div>

          {activeLoans.length === 0 ? (
            <div className="text-center py-10 px-4 rounded-2xl bg-[#F7F5FC] border border-dashed border-[#E4E0F0]">
              <div className="w-12 h-12 rounded-2xl bg-white border border-[#E4E0F0] flex items-center justify-center text-slate-400 mx-auto mb-3">
                <BookOpen className="w-6 h-6 text-violet-700" />
              </div>
              <h4 className="text-sm font-bold text-slate-800">Hazırda borcda kitabınız yoxdur</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Elektron kitab fondundan istədiyiniz kitabı seçib kitabxanaya yaxınlaşaraq bilet nömrənizlə ({ticketNumber}) əldə edə bilərsiniz.
              </p>
              <Link
                href="/portal/kataloq"
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-violet-700 hover:bg-violet-800 transition-all shadow-xs cursor-pointer"
              >
                <span>Fondda Axtarış</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {activeLoans.map((loan) => (
                <div
                  key={loan.id}
                  className="p-4 rounded-2xl border border-[#E4E0F0] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{loan.bookTitle}</h4>
                    <p className="text-xs text-slate-500">{loan.bookAuthor}</p>
                    <span className="inline-block mt-1 font-mono text-[10px] font-bold text-violet-700 bg-violet-50 px-2 py-0.5 rounded border border-violet-200/50">
                      İnventar: {loan.inventoryNumber}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <div className="text-left sm:text-right">
                      <span className="text-[11px] text-slate-400 block">Təhvil tarixi:</span>
                      <span className="font-semibold text-slate-800 font-mono">{loan.dueDate}</span>
                    </div>
                    {loan.status === "Gecikib" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Gecikib
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-violet-50 text-violet-800 border border-violet-200">
                        <Clock className="w-3.5 h-3.5" />
                        Oxunur
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reservation History Section */}
        <div className="bg-white rounded-3xl border border-[#E4E0F0] border-t-2 border-violet-800 shadow-sm p-4 sm:p-8">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-violet-700" />
                <span>Rezervasiya Tarixçəsi</span>
              </h2>
              <p className="text-xs text-slate-500">Növbəyə durduğunuz və təhvil gözləyən kitab rezervasiyaları</p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-violet-50 text-violet-800 border border-violet-200">
              {reservations.length} rezervasiya
            </span>
          </div>

          {reservations.length === 0 ? (
            <div className="text-center py-8 px-4 rounded-2xl bg-[#F7F5FC] border border-dashed border-[#E4E0F0]">
              <div className="w-10 h-10 rounded-xl bg-white border border-[#E4E0F0] flex items-center justify-center text-violet-700 mx-auto mb-2">
                <Bookmark className="w-5 h-5" />
              </div>
              <h4 className="text-xs font-bold text-slate-700">Aktiv rezervasiya tapılmadı</h4>
              <p className="text-[11px] text-slate-400 max-w-sm mx-auto mt-0.5">
                Kitabxana fondunda hazırda fondda olmayan nəşrləri növbəyə yazılaraq rezerv edə bilərsiniz.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reservations.map((res) => (
                <div
                  key={res.id}
                  className="p-4 rounded-2xl border border-[#E4E0F0] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{res.bookTitle}</h4>
                    <p className="text-xs text-slate-500">{res.bookAuthor}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[11px] text-slate-400">
                        Rezerv tarixi: <span className="font-mono text-slate-600">{res.reservedDate}</span>
                      </span>
                      {res.queuePosition > 0 && (
                        <span className="text-[10px] bg-violet-50 text-violet-800 font-bold px-2 py-0.5 rounded border border-violet-100">
                          Növbə: №{res.queuePosition}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                        res.status === "Nüsxə ayrıldı"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : res.status === "Tamamlandı"
                          ? "bg-slate-100 text-slate-600 border border-slate-200"
                          : res.status === "Ləğv edildi"
                          ? "bg-rose-50 text-rose-700 border border-rose-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {res.status === "Nüsxə ayrıldı" ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : res.status === "Gözləyir" ? (
                        <Clock className="w-3.5 h-3.5" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" />
                      )}
                      <span>{res.status}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="mt-12 py-6 text-center text-xs text-slate-400 border-t border-[#E4E0F0]">
          <span>Elektron Kitabxana © 2026 • Lənkəran Dövlət Peşə Təhsil Mərkəzi</span>
        </footer>

        {/* E-Library Reader Document Preview Modal */}
        {previewResource && (
          <DocumentPreviewModal
            isOpen={Boolean(previewResource)}
            resource={previewResource}
            onClose={() => setPreviewResource(null)}
          />
        )}
      </main>
    </div>
  );
}

export default function ReaderPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F5FC] flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-4 border-violet-700 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-medium text-slate-500">Məlumatlar yüklənir...</p>
          </div>
        </div>
      }
    >
      <ReaderPortalContent />
    </Suspense>
  );
}
