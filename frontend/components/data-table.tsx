"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export interface Column<T> {
  id: string;
  header: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  cell: (row: T) => React.ReactNode;
}

export interface RowAction {
  label: string;
  onClick: () => void;
  destructive?: boolean;
}

export interface TableFilter {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}

interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  searchText: (row: T) => string;
  searchPlaceholder?: string;
  filters?: TableFilter[];
  actions?: (row: T) => RowAction[];
  empty?: string;
}

type SortState = { id: string; direction: "asc" | "desc" };

export function DataTable<T>({ rows, columns, searchText, searchPlaceholder = "Search", filters = [], actions, empty = "Nothing matches." }: DataTableProps<T>) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortState>({ id: "__sn", direction: "asc" });
  const indexed = useMemo(() => rows.map((row, index) => ({ row, sn: index + 1 })), [rows]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let next = indexed.filter((item) => !needle || searchText(item.row).toLowerCase().includes(needle));
    next = [...next].sort((left, right) => {
      const column = columns.find((item) => item.id === sort.id);
      const a = sort.id === "__sn" ? left.sn : column?.sortValue?.(left.row) ?? "";
      const b = sort.id === "__sn" ? right.sn : column?.sortValue?.(right.row) ?? "";
      if (a < b) return sort.direction === "asc" ? -1 : 1;
      if (a > b) return sort.direction === "asc" ? 1 : -1;
      return left.sn - right.sn;
    });
    return next;
  }, [indexed, query, sort, columns, searchText]);

  const toggleSort = (id: string) => {
    setSort((current) => (current.id === id ? { id, direction: current.direction === "asc" ? "desc" : "asc" } : { id, direction: "asc" }));
  };

  const SortIcon = ({ id }: { id: string }) => {
    if (sort.id !== id) return <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />;
    return sort.direction === "asc" ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative md:max-w-sm md:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={searchPlaceholder} className="pl-9" aria-label={searchPlaceholder} />
        </div>
        {filters.map((filter) => (
          <label key={filter.id} className="text-sm text-muted-foreground">
            <span className="mr-2">{filter.label}</span>
            <select className="field h-10 w-full md:w-auto" value={filter.value} onChange={(event) => filter.onChange(event.target.value)} aria-label={filter.label}>
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      <div className="space-y-3 md:hidden">
        {visible.length === 0 && <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">{empty}</p>}
        {visible.map((item, index) => (
          <Card key={index} className="space-y-3 p-4">
            <p className="text-xs font-medium text-muted-foreground">S/N {index + 1}</p>
            {columns.map((column) => (
              <div key={column.id} className="flex items-start justify-between gap-3 text-sm">
                <span className="text-muted-foreground">{column.header}</span>
                <span className="text-right">{column.cell(item.row)}</span>
              </div>
            ))}
            {actions && <ActionList items={actions(item.row)} />}
          </Card>
        ))}
      </div>

      <Card className="hidden overflow-hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort("__sn")}>
                  S/N <SortIcon id="__sn" />
                </button>
              </TableHead>
              {columns.map((column) => (
                <TableHead key={column.id}>
                  {column.sortable ? (
                    <button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort(column.id)}>
                      {column.header} <SortIcon id={column.id} />
                    </button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              ))}
              {actions && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns.length + (actions ? 2 : 1)} className="py-8 text-center text-muted-foreground">
                  {empty}
                </TableCell>
              </TableRow>
            )}
            {visible.map((item, index) => (
              <TableRow key={index}>
                <TableCell className="text-muted-foreground">{index + 1}</TableCell>
                {columns.map((column) => (
                  <TableCell key={column.id}>{column.cell(item.row)}</TableCell>
                ))}
                {actions && (
                  <TableCell className="text-right">
                    <ActionMenu items={actions(item.row)} />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

function ActionMenu({ items }: { items: RowAction[] }) {
  if (items.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm">
          Actions
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {items.map((item) => (
          <DropdownMenuItem key={item.label} className={item.destructive ? "text-destructive" : ""} onSelect={item.onClick}>
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ActionList({ items }: { items: RowAction[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {items.map((item) => (
        <Button key={item.label} size="sm" variant={item.destructive ? "destructive" : "secondary"} onClick={item.onClick}>
          {item.label}
        </Button>
      ))}
    </div>
  );
}
