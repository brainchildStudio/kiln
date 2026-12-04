import { Link } from './router'

export function Home() {
  return (
    <main className="home">
      <h1>킬른</h1>
      <p className="home-sub">설계 판</p>
      <ul>
        <li>
          <Link to="/design/ia">IA 판</Link>
        </li>
        <li>
          <Link to="/design/flow">Flow 판</Link>
        </li>
      </ul>
    </main>
  )
}
