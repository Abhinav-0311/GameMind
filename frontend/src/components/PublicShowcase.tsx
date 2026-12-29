import Image from "next/image";
import styles from "./PublicShowcase.module.css";

const repository = "https://github.com/Abhinav-0311/GameMind";

export default function PublicShowcase() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Image src="/brand/gamemind-logo.svg" alt="GameMind" width={163} height={43} priority />
        <a href={repository}>GitHub</a>
      </header>

      <div className={styles.content}>
        <section className={styles.intro} aria-labelledby="showcase-title">
          <p className={styles.label}>PUBLIC DEMO</p>
          <h1 id="showcase-title">From game design doc to playable quest.</h1>
          <p>
            GameMind helps indie developers review cited quests and NPC dialogue, approve a draft,
            and download a handoff. Follow CyberRakshak from the dashboard to the safe exit in Unity.
          </p>
          <div className={styles.actions}>
            <a className={styles.primary} href="/demo/cyberrakshak-approved.md" download>Download approved brief</a>
            <a href={`${repository}#run-locally`}>Run the dashboard locally</a>
          </div>
          <p className={styles.note}>
            This demo uses a saved run. Uploads and new AI runs are available in the local dashboard.
          </p>
        </section>

        <figure className={styles.recording}>
          <video
            aria-label="CyberRakshak dashboard and Unity walkthrough"
            controls
            playsInline
            muted
            preload="metadata"
            poster="/demo/cyberrakshak-preview.jpg"
            width={1440}
            height={1000}
          >
            <source src="/demo/cyberrakshak-unity.mp4" type="video/mp4" />
            <a href="/demo/cyberrakshak-unity.mp4">Download the walkthrough</a>
          </video>
          <figcaption>CyberRakshak · Approved bundle to quest completion · 50 seconds</figcaption>
        </figure>
      </div>
    </main>
  );
}
