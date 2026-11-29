"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Tabs as TabsPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn(
        "group/tabs flex gap-2 data-horizontal:flex-col",
        className
      )}
      {...props}
    />
  )
}

const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit items-center justify-center rounded-lg p-1 text-muted-foreground group-data-horizontal/tabs:h-auto group-data-horizontal/tabs:min-h-11 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none",
  {
    variants: {
      variant: {
        default:
          "bg-linear-to-b from-slate-100/95 to-slate-200/60 shadow-inner ring-1 ring-slate-900/6 rounded-xl",
        line: "gap-1 bg-transparent",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> &
  VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        // shape and text
        "relative inline-flex flex-1 cursor-pointer items-center self-stretch justify-center gap-2 rounded-lg border border-transparent px-4 py-1.5 text-sm font-semibold whitespace-nowrap text-foreground/55 transition-all duration-200 group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start",
        // hover and a soft, role-coloured keyboard focus (no heavy outline)
        "hover:text-foreground focus-visible:ring-2 focus-visible:ring-(--role)/35 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 group-data-[variant=default]/tabs-list:hover:bg-white/60",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg]:transition-colors",
        // active tab in the default (pill) style: a raised white pill with the role colour on its edge and icon
        "group-data-[variant=default]/tabs-list:data-active:bg-white group-data-[variant=default]/tabs-list:data-active:text-(--role-ink) group-data-[variant=default]/tabs-list:data-active:shadow-md group-data-[variant=default]/tabs-list:data-active:shadow-slate-900/10 group-data-[variant=default]/tabs-list:data-active:ring-1 group-data-[variant=default]/tabs-list:data-active:ring-(--role)/30 group-data-[variant=default]/tabs-list:data-active:[&_svg]:text-(--role)",
        // the coloured bar under the active tab
        "after:absolute after:rounded-full after:opacity-0 after:transition-opacity group-data-horizontal/tabs:after:inset-x-4 group-data-horizontal/tabs:after:bottom-0.5 group-data-horizontal/tabs:after:h-0.5 group-data-vertical/tabs:after:inset-y-2 group-data-vertical/tabs:after:right-0 group-data-vertical/tabs:after:w-0.5 group-data-[variant=default]/tabs-list:after:bg-linear-to-r group-data-[variant=default]/tabs-list:after:from-(--role) group-data-[variant=default]/tabs-list:after:to-(--role-2) group-data-[variant=default]/tabs-list:data-active:after:opacity-100",
        // line style (kept for places that use it)
        "group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent group-data-[variant=line]/tabs-list:after:bg-foreground group-data-[variant=line]/tabs-list:data-active:after:opacity-100 group-data-[variant=line]/tabs-list:data-active:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 text-sm outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants }
