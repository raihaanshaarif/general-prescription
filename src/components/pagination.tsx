"use client";

import { Children, useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Rows shown per page on every list unless a screen asks for something else. */
export const DEFAULT_PAGE_SIZE = 30;

interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export function Pagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
}: PaginationProps) {
  const totalPages = Math.ceil(totalItems / pageSize);

  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100">
      <p className="text-xs text-slate-500">
        Showing {(currentPage - 1) * pageSize + 1}–
        {Math.min(currentPage * pageSize, totalItems)} of {totalItems}
      </p>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="p-1.5 hover:bg-slate-100 rounded-lg disabled:opacity-30 disabled:pointer-events-none transition-colors"
        >
          <ChevronLeft size={14} className="text-slate-500" />
        </button>
        {Array.from({ length: Math.min(totalPages, 5) }).map((_, i) => {
          let page: number;
          if (totalPages <= 5) {
            page = i + 1;
          } else if (currentPage <= 3) {
            page = i + 1;
          } else if (currentPage >= totalPages - 2) {
            page = totalPages - 4 + i;
          } else {
            page = currentPage - 2 + i;
          }

          return (
            <button
              key={page}
              onClick={() => onPageChange(page)}
              className={`w-7 h-7 text-xs rounded-lg transition-colors ${
                page === currentPage
                  ? "bg-primary-600 text-white font-medium"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {page}
            </button>
          );
        })}
        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="p-1.5 hover:bg-slate-100 rounded-lg disabled:opacity-30 disabled:pointer-events-none transition-colors"
        >
          <ChevronRight size={14} className="text-slate-500" />
        </button>
      </div>
    </div>
  );
}

/**
 * Hook to paginate an array client-side
 */
export function usePagination<T>(items: T[], pageSize: number = DEFAULT_PAGE_SIZE) {
  const [page, setCurrentPage] = useState(1);
  const totalItems = items.length;
  const lastPage = Math.max(1, Math.ceil(totalItems / pageSize));
  // A search or a delete can shrink the list below the page being viewed.
  const currentPage = Math.min(page, lastPage);
  const paginatedItems = items.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return {
    items: paginatedItems,
    currentPage,
    totalItems,
    pageSize,
    setPage: setCurrentPage,
  };
}

/**
 * Drop-in replacement for <tbody> that shows its rows one page at a time.
 * Each direct child counts as one row, so a row with an expandable detail
 * row should be wrapped in a fragment. The pager sits in a <tfoot> and is
 * hidden when everything fits on one page.
 */
export function PagedBody({
  children,
  pageSize = DEFAULT_PAGE_SIZE,
  className,
}: {
  children: ReactNode;
  pageSize?: number;
  className?: string;
}) {
  const rows = Children.toArray(children);
  const [page, setPage] = useState(1);
  const lastPage = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, lastPage);

  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  // A printed report shows every row, not just the page on screen
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const on = () => setPrinting(true);
    const off = () => setPrinting(false);
    window.addEventListener("beforeprint", on);
    window.addEventListener("afterprint", off);
    return () => {
      window.removeEventListener("beforeprint", on);
      window.removeEventListener("afterprint", off);
    };
  }, []);

  return (
    <>
      <tbody className={className}>
        {printing ? rows : rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)}
      </tbody>
      {rows.length > pageSize && (
        <tfoot className="print:hidden">
          <tr>
            <td colSpan={100} className="!p-0">
              <Pagination
                currentPage={currentPage}
                totalItems={rows.length}
                pageSize={pageSize}
                onPageChange={setPage}
              />
            </td>
          </tr>
        </tfoot>
      )}
    </>
  );
}
