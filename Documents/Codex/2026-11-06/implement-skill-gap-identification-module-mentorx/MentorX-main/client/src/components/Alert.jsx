export default function Alert({ error, success }) { const message = success || error; return message ? <p className={`alert ${success ? 'success' : 'error'}`}>{message}</p> : null; }
