import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, MessageCircle, Send } from 'lucide-react'
import { Dialog } from './shared'
import './ask.css'

type Reply = { answer: string; source: string; link: string }
type AskProps = {
  send: (question: string, allowModel: boolean) => Promise<Reply>
  modelEnabled: boolean
}

const examples = [
  'Kal hoodie sukh jayegi?',
  'When will it be sunny?',
  'When can I drive without fog or snow?',
  'When should I take a bath?',
  'Pick a winter film and snacks',
]

export function Ask(props: AskProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="ask-launch" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <MessageCircle size={17} /> Ask Dhoop
      </button>
      {open && createPortal(<Question {...props} close={() => setOpen(false)} />, document.body)}
    </>
  )
}

function Question({ send, modelEnabled, close }: AskProps & { close: () => void }) {
  const [text, setText] = useState('')
  const [optIn, setOptIn] = useState(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [reply, setReply] = useState<Reply>()

  async function submit() {
    if (!text.trim() || pending) return
    setPending(true)
    setReply(undefined)
    setFailed(false)
    try {
      setReply(await send(text.trim(), optIn && modelEnabled))
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  const destination = reply?.link.startsWith('#laundry')
    ? 'Check laundry'
    : reply?.link.startsWith('#cosy')
      ? 'See cosy picks'
      : reply?.link.startsWith('#forecast')
        ? 'See forecast'
        : ''

  return (
    <Dialog title="Ask Dhoop" close={close}>
      <p>Ask about today or tomorrow in English or Hinglish.</p>
      <form
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="ask-input">
          <input
            aria-label="Your question"
            placeholder="Will my hoodie dry today?"
            value={text}
            autoComplete="off"
            maxLength={240}
            disabled={pending}
            onChange={(e) => {
              setText(e.target.value)
              setReply(undefined)
              setFailed(false)
            }}
          />
          <button disabled={pending || !text.trim()} aria-label="Send question">
            <Send size={18} />
          </button>
        </div>
        {modelEnabled && (
          <label>
            <input
              type="checkbox"
              checked={optIn}
              disabled={pending}
              onChange={(e) => setOptIn(e.target.checked)}
            />
            Send my question to Amazon Bedrock for interpretation
          </label>
        )}
        <div role="status">
          {pending && <p>Checking your plan…</p>}
          {failed && <p>Couldn’t reach Dhoop. Try sending your question again.</p>}
          {reply && (
            <div className="ask-answer">
              <small>
                {reply.source === 'bedrock' ? 'Interpreted by Amazon Bedrock' : 'Dhoop planner'}
              </small>
              <p>{reply.answer}</p>
              {destination && (
                <a className="more" href={reply.link} onClick={close}>
                  {destination} <ArrowRight size={16} />
                </a>
              )}
            </div>
          )}
        </div>
        {!pending && !reply && (
          <div className="ask-examples">
            <small>Try a question</small>
            {examples.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  setText(example)
                  setFailed(false)
                }}
              >
                {example}
              </button>
            ))}
          </div>
        )}
      </form>
    </Dialog>
  )
}
