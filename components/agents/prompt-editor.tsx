"use client"

import { useEditor, EditorContent, ReactNodeViewRenderer, NodeViewWrapper } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { mergeAttributes, Node } from '@tiptap/core'
import { Image as ImageIcon, Music, Video } from 'lucide-react'
import { useEffect, forwardRef, useImperativeHandle } from 'react'

// --- 1. Custom Node View Component (The Colored Badge) ---
function MediaBadgeComponent(props: any) {
  const { type, title } = props.node.attrs

  const config = {
    imagem: { color: 'bg-blue-500/20 text-blue-400 border-blue-500/30', icon: ImageIcon, label: 'Imagem' },
    audio: { color: 'bg-green-500/20 text-green-400 border-green-500/30', icon: Music, label: 'Áudio' },
    video: { color: 'bg-red-500/20 text-red-400 border-red-500/30', icon: Video, label: 'Vídeo' },
  }

  const { color, icon: Icon, label } = config[type as keyof typeof config] || config.imagem
  const displayTitle = title ? title : label

  return (
    <NodeViewWrapper className="inline-block" as="span" data-drag-handle>
      <span contentEditable={false} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${color} mx-1 cursor-grab active:cursor-grabbing align-middle select-none transition-transform hover:scale-105 shadow-sm`}>
        <Icon className="h-3.5 w-3.5" />
        {displayTitle}
      </span>
    </NodeViewWrapper>
  )
}

// --- 2. TipTap Extension Definition ---
const MediaBadge = Node.create({
  name: 'mediaBadge',
  group: 'inline',
  inline: true,
  selectable: true,
  draggable: true,
  atom: true,

  addAttributes() {
    return {
      type: { default: 'imagem' },
      url: { default: '' },
      title: { default: '' },
    }
  },

  parseHTML() {
    return [{ tag: 'media-badge' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['media-badge', mergeAttributes(HTMLAttributes)]
  },

  addNodeView() {
    return ReactNodeViewRenderer(MediaBadgeComponent)
  },
})

// --- 3. Parser Helpers ---
function parseRawPromptToHTML(raw: string) {
  if (!raw) return ""
  
  // Prevent HTML injection from raw text before adding our tags
  let html = raw.replace(/</g, '&lt;').replace(/>/g, '&gt;')
  
  html = html.replace(/\n/g, '<br>')
  
  html = html.replace(/\[\[E envie a imagem(?: "([^"]+)")? usando a tool 'envia_imagem':\s*(.*?)\]\]/g, (match, title, url) => {
    return `<media-badge type="imagem" url="${url.trim()}" title="${title || ''}"></media-badge>`
  })
  html = html.replace(/\[\[E envie o audio(?: "([^"]+)")? usando a tool 'enviar_audio':\s*(.*?)\]\]/g, (match, title, url) => {
    return `<media-badge type="audio" url="${url.trim()}" title="${title || ''}"></media-badge>`
  })
  html = html.replace(/\[\[E envie o video(?: "([^"]+)")? usando a tool 'envia_video':\s*(.*?)\]\]/g, (match, title, url) => {
    return `<media-badge type="video" url="${url.trim()}" title="${title || ''}"></media-badge>`
  })
  
  return html
}

function jsonToRawPrompt(json: any): string {
  if (!json) return ""
  if (Array.isArray(json)) {
    return json.map(jsonToRawPrompt).join("")
  }
  
  let result = ""
  if (json.type === 'doc') {
    return jsonToRawPrompt(json.content)
  }
  if (json.type === 'paragraph') {
    result += json.content ? jsonToRawPrompt(json.content) : ""
    result += "\n"
  } else if (json.type === 'text') {
    result += json.text
  } else if (json.type === 'hardBreak') {
    result += "\n"
  } else if (json.type === 'mediaBadge') {
    const { type, url, title } = json.attrs
    const titleStr = title ? ` "${title}"` : ""
    
    if (type === 'imagem') {
      result += `[[E envie a imagem${titleStr} usando a tool 'envia_imagem': \n${url}]]`
    } else if (type === 'audio') {
      result += `[[E envie o audio${titleStr} usando a tool 'enviar_audio': \n${url}]]`
    } else if (type === 'video') {
      result += `[[E envie o video${titleStr} usando a tool 'envia_video': \n${url}]]`
    }
  }
  
  return result
}

// --- 4. Main Component ---
export interface PromptEditorRef {
  insertMedia: (type: 'imagem' | 'audio' | 'video', url: string, title?: string) => void
}

interface PromptEditorProps {
  value: string
  onChange: (val: string) => void
  placeholder?: string
}

export const PromptEditor = forwardRef<PromptEditorRef, PromptEditorProps>(({ value, onChange, placeholder }, ref) => {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        bulletList: false,
        orderedList: false,
        codeBlock: false,
        blockquote: false,
      }),
      Placeholder.configure({
        placeholder: placeholder || 'Descreva como o agente deve se comportar...',
      }),
      MediaBadge,
    ],
    content: parseRawPromptToHTML(value),
    onUpdate: ({ editor }) => {
      const rawText = jsonToRawPrompt(editor.getJSON())
      onChange(rawText.trimEnd())
    },
    editorProps: {
      attributes: {
        class: 'prose prose-invert max-w-none min-h-[300px] outline-none p-4 font-mono text-sm leading-relaxed',
      },
      handleDrop: (view, event, slice, moved) => {
        if (!moved && event.dataTransfer) {
          const data = event.dataTransfer.getData('application/vnd.media-badge')
          if (data) {
            try {
              const parsed = JSON.parse(data)
              const coordinates = view.posAtCoords({ left: event.clientX, top: event.clientY })
              if (coordinates) {
                const { schema } = view.state
                const node = schema.nodes.mediaBadge.create({ 
                  type: parsed.type, 
                  url: parsed.url, 
                  title: parsed.title 
                })
                const transaction = view.state.tr.insert(coordinates.pos, node)
                view.dispatch(transaction)
                
                const spaceTransaction = view.state.tr.insertText(' ', coordinates.pos + 1)
                view.dispatch(spaceTransaction)
                
                event.preventDefault()
                return true
              }
            } catch (e) {
              console.error(e)
            }
          }
        }
        return false
      }
    },
  })

  useImperativeHandle(ref, () => ({
    insertMedia: (type, url, title) => {
      if (editor) {
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'mediaBadge',
            attrs: { type, url, title: title || '' },
          })
          .insertContent(' ')
          .run()
      }
    }
  }))

  useEffect(() => {
    if (editor && value !== undefined) {
      const currentRaw = jsonToRawPrompt(editor.getJSON()).trimEnd()
      if (value !== currentRaw) {
        editor.commands.setContent(parseRawPromptToHTML(value))
      }
    }
  }, [value, editor])

  return (
    <div className="rounded-md border border-white/10 bg-black/20 focus-within:border-indigo-500/50 transition-colors overflow-hidden tiptap-editor-wrapper">
      <EditorContent editor={editor} className="cursor-text min-h-[300px]" />
    </div>
  )
})
PromptEditor.displayName = 'PromptEditor'
