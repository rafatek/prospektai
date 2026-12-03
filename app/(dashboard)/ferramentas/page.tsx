"use client"

import { Button } from "@/components/ui/button"
import { Download, Sparkles, Lock, ArrowUpRight, HardDrive } from "lucide-react"
import Link from "next/link"
import Image from "next/image"
import { usePlan } from "@/components/plan-provider"
import { formatBytes } from "@/lib/plans"

export default function FerramentasPage() {
  const { tools, hasFeature, upgradePlan, allPlans } = usePlan()

  return (
    <div className="space-y-8 p-1">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">
          Ferramentas
        </h1>
        <p className="text-muted-foreground">
          Baixe nossas extensões e potencialize sua prospecção.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {tools.map((tool) => {
          const unlocked = hasFeature(tool.required_feature)
          const downloadHref =
            tool.download_type === "vps" && tool.file_name
              ? `/api/tools/download/${encodeURIComponent(tool.file_name)}`
              : tool.external_url || "#"
          const isCrxFile = downloadHref.toLowerCase().split("?")[0].endsWith(".crx")
          const isExternalUrl = (tool.download_type !== "vps" && !downloadHref.startsWith("/")) || isCrxFile
          const isDirectDownload = !isCrxFile && (tool.download_type === "vps" || downloadHref.startsWith("/"))

          const targetUpgrade =
            (tool.required_feature &&
              allPlans.find((p) => Boolean(p.features?.[tool.required_feature!]) && Boolean(p.checkout_url))) ||
            upgradePlan
          const upgradeUrl =
            targetUpgrade?.checkout_url ||
            process.env.NEXT_PUBLIC_KIWIFY_CHECKOUT_URL ||
            "/conta"

          return (
            <div key={tool.id || tool.slug} className="group flex flex-col gap-3">
              {/* Card Container */}
              <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border/50 bg-muted/20 shadow-lg transition-all duration-300 hover:shadow-primary/20 hover:border-primary/50">
                {/* Cover Image with Zoom Effect */}
                <div className="absolute inset-0 h-full w-full transition-transform duration-500 group-hover:scale-110">
                  <Image
                    src={tool.image_url || "/maps.png"}
                    alt={tool.name}
                    fill
                    className={`object-cover ${!unlocked ? "grayscale opacity-60" : ""}`}
                  />
                </div>

                {/* Locked Indicator Badge when plan doesn't include tool */}
                {!unlocked && (
                  <div className="absolute inset-0 bg-black/45 flex items-center justify-center group-hover:opacity-0 transition-opacity duration-300">
                    <div className="flex items-center gap-2 rounded-full bg-black/80 border border-amber-500/40 px-4 py-1.5 text-xs font-semibold text-amber-300">
                      <Lock className="h-3.5 w-3.5" />
                      Exclusivo {targetUpgrade?.name || "Plano Superior"}
                    </div>
                  </div>
                )}

                {/* Dark Overlay on Hover */}
                <div className="absolute inset-0 bg-black/0 transition-colors duration-300 group-hover:bg-black/90 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 p-6 text-center">
                  {/* Description */}
                  <p className="text-sm text-gray-200 mb-5 translate-y-4 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 delay-75">
                    {tool.description}
                  </p>

                  {/* Action Buttons */}
                  <div className="flex flex-col gap-3 w-full max-w-[210px] translate-y-4 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 delay-100">
                    {unlocked ? (
                      <a
                        href={downloadHref}
                        download={
                          isCrxFile
                            ? undefined
                            : tool.download_type === "vps"
                            ? tool.file_name || true
                            : isDirectDownload
                            ? true
                            : undefined
                        }
                        target={isExternalUrl ? "_blank" : undefined}
                        rel={isExternalUrl ? "noopener noreferrer" : undefined}
                      >
                        <Button className="w-full relative bg-primary text-primary-foreground hover:bg-primary/90 font-bold shadow-[0_0_20px_rgba(37,99,235,0.3)] hover:shadow-[0_0_30px_rgba(37,99,235,0.5)] transition-shadow">
                          <Download className="mr-2 h-4 w-4" />
                          OBTER {tool.version ? `v${tool.version}` : ""}
                        </Button>
                      </a>
                    ) : (
                      <Link
                        href={upgradeUrl}
                        target={upgradeUrl.startsWith("http") ? "_blank" : undefined}
                        rel={upgradeUrl.startsWith("http") ? "noopener noreferrer" : undefined}
                      >
                        <Button className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold">
                          <Lock className="mr-2 h-4 w-4" />
                          Fazer Upgrade
                          <ArrowUpRight className="ml-1 h-4 w-4" />
                        </Button>
                      </Link>
                    )}

                    {/* Tutorial Button */}
                    {tool.tutorial_youtube_url && (
                      <Link href={tool.tutorial_youtube_url} target="_blank" rel="noopener noreferrer">
                        <Button
                          variant="outline"
                          className="w-full bg-black/40 border-white/20 text-white hover:bg-white/10 hover:text-white backdrop-blur-sm"
                        >
                          <Sparkles className="mr-2 h-4 w-4" />
                          Ver Tutorial
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>

                {/* Tag */}
                {tool.tag && (
                  <div className="absolute top-3 right-3 opacity-100 group-hover:opacity-0 transition-opacity duration-300">
                    <div className="bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/10 text-[10px] font-bold tracking-wider text-white">
                      {tool.tag}
                    </div>
                  </div>
                )}

                {tool.download_type === "vps" && tool.file_size_bytes > 0 && (
                  <div className="absolute bottom-3 left-3 opacity-100 group-hover:opacity-0 transition-opacity duration-300">
                    <div className="bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10 text-[10px] font-medium text-gray-200 flex items-center gap-1">
                      <HardDrive className="h-3 w-3 text-primary" />
                      {formatBytes(tool.file_size_bytes)}
                    </div>
                  </div>
                )}
              </div>

              {/* Tool Name Below Card */}
              <div className="flex items-center justify-between px-1">
                <h3 className="font-medium text-lg text-foreground/90 group-hover:text-primary transition-colors">
                  {tool.name}
                </h3>
                <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                  {unlocked ? (
                    <Sparkles className="h-4 w-4 text-primary" />
                  ) : (
                    <Lock className="h-4 w-4 text-amber-400" />
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
