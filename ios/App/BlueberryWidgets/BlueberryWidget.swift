// Blueberry's home-screen and lock-screen widget (WidgetKit, SwiftUI).
//
// Reads the WidgetData JSON the BlueberryWidgets plugin writes into the App
// Group (Shared/WidgetShared.swift). Families:
//
//   systemSmall           Bloom, streak, cards due; "Focus" button on iOS 17+
//   systemMedium          Bloom and streak, cards due, focus minutes today,
//                         "Start focus" (App Intent on iOS 17+, a link on 16)
//   accessoryCircular     streak (lock screen)
//   accessoryRectangular  streak, cards due, focus minutes (lock screen)
//   accessoryInline       streak and cards due, one line above the clock
//
// Data older than a day is greyed out and Bloom shows as sleepy, because the
// streak and the counts may have moved since (CONTRACT.md). Focus minutes read
// 0 after local midnight until the app writes again.

import WidgetKit
import SwiftUI
import AppIntents // Button(intent:) is the SwiftUI and AppIntents cross-import

// MARK: Colours (Blueberry's: primary #2742a5, sky #bfe3f0)

extension Color {
    static let bbPrimary = Color(red: 0x27 / 255, green: 0x42 / 255, blue: 0xA5 / 255)
    static let bbSky = Color(red: 0xBF / 255, green: 0xE3 / 255, blue: 0xF0 / 255)
    static let bbInk = Color(red: 0x0B / 255, green: 0x0B / 255, blue: 0x14 / 255)
}

// MARK: Timeline

struct BlueberryEntry: TimelineEntry {
    let date: Date
    let data: WidgetData?
}

extension WidgetData {
    /// The widget gallery's preview only. Never shown as real numbers.
    static let sample = WidgetData(
        streak: 12, cardsDue: 8, focusMinutesToday: 25, bloomMood: .happy,
        updatedAt: Date().timeIntervalSince1970 * 1000
    )
}

struct BlueberryProvider: TimelineProvider {
    func placeholder(in context: Context) -> BlueberryEntry {
        BlueberryEntry(date: Date(), data: .sample)
    }

    func getSnapshot(in context: Context, completion: @escaping (BlueberryEntry) -> Void) {
        let stored = WidgetStore.read()
        completion(BlueberryEntry(date: Date(), data: stored ?? (context.isPreview ? .sample : nil)))
    }

    /// One entry now, one at local midnight (focus minutes go back to 0) and
    /// one when the data turns a day old (grey). The app's own writes reload
    /// the timeline in between.
    func getTimeline(in context: Context, completion: @escaping (Timeline<BlueberryEntry>) -> Void) {
        let now = Date()
        let data = WidgetStore.read()
        var dates = [now]
        if let data = data {
            let calendar = Calendar.current
            if let midnight = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now)) {
                dates.append(midnight)
            }
            let stale = data.updatedDate.addingTimeInterval(WidgetData.staleAfter)
            if stale > now { dates.append(stale) }
        }
        let entries = dates.sorted().map { BlueberryEntry(date: $0, data: data) }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

// MARK: What an entry shows

/// The numbers as of the entry's date.
struct WidgetFacts {
    let streak: Int
    let cardsDue: Int
    let focusMinutes: Int
    let mood: BloomMood
    let stale: Bool

    init(_ data: WidgetData, at date: Date) {
        stale = data.isStale(at: date)
        streak = data.streak
        cardsDue = data.cardsDue
        focusMinutes = data.focusMinutes(at: date)
        mood = stale ? .sleepy : data.bloomMood
    }

    var cardsLabel: String { cardsDue == 1 ? "card due" : "cards due" }
    var number: Color { stale ? Color.bbInk.opacity(0.35) : .bbPrimary }
    var label: Color { Color.bbInk.opacity(stale ? 0.35 : 0.7) }
}

// MARK: Pieces

struct BloomImage: View {
    let mood: BloomMood
    let size: CGFloat

    var body: some View {
        Image(mood.imageName)
            .resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

/// "Start focus": an App Intent button on iOS 17 and later. On iOS 16 the
/// full button is a deep link (medium only; a small widget cannot hold a link
/// there, so the compact one is left out and the whole widget opens the app).
struct StartFocusButton: View {
    let compact: Bool

    var body: some View {
        if #available(iOS 17.0, *) {
            Button(intent: StartFocusIntent()) { label }
                .buttonStyle(.plain)
        } else if !compact {
            Link(destination: BlueberryRoute.focus.url) { label }
        }
    }

    private var label: some View {
        HStack(spacing: 5) {
            Image(systemName: "timer")
            if !compact { Text("Start focus") }
        }
        .font(.system(size: compact ? 15 : 14, weight: .bold, design: .rounded))
        .foregroundColor(.white)
        .padding(.horizontal, compact ? 9 : 14)
        .padding(.vertical, compact ? 9 : 8)
        .background(Capsule().fill(Color.bbPrimary))
        .accessibilityLabel("Start focus")
    }
}

struct EmptyStateView: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            BloomImage(mood: .sleepy, size: 52)
            Spacer(minLength: 0)
            Text("Open Blueberry to see your streak.")
                .font(.system(size: 14, weight: .semibold, design: .rounded))
                .foregroundColor(.bbInk.opacity(0.75))
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

// MARK: Families

struct SmallView: View {
    let facts: WidgetFacts

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                BloomImage(mood: facts.mood, size: 52)
                Spacer(minLength: 0)
                StartFocusButton(compact: true)
            }
            Spacer(minLength: 0)
            Text("\(facts.streak)")
                .font(.system(size: 34, weight: .heavy, design: .rounded))
                .foregroundColor(facts.number)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
            Text("day streak")
                .font(.system(size: 13, weight: .semibold, design: .rounded))
                .foregroundColor(facts.label)
            Text("\(facts.cardsDue) \(facts.cardsLabel)")
                .font(.system(size: 12, weight: .medium, design: .rounded))
                .foregroundColor(facts.label)
                .padding(.top, 2)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct MediumView: View {
    let facts: WidgetFacts

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 0) {
                BloomImage(mood: facts.mood, size: 64)
                Spacer(minLength: 0)
                Text("\(facts.streak)")
                    .font(.system(size: 34, weight: .heavy, design: .rounded))
                    .foregroundColor(facts.number)
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
                Text("day streak")
                    .font(.system(size: 13, weight: .semibold, design: .rounded))
                    .foregroundColor(facts.label)
            }
            .frame(maxHeight: .infinity, alignment: .topLeading)

            VStack(alignment: .leading, spacing: 8) {
                Link(destination: BlueberryRoute.cards.url) {
                    stat(facts.cardsDue, facts.cardsLabel)
                }
                Link(destination: BlueberryRoute.focus.url) {
                    stat(facts.focusMinutes, "min focused today")
                }
                Spacer(minLength: 0)
                StartFocusButton(compact: false)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private func stat(_ value: Int, _ label: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text("\(value)")
                .font(.system(size: 24, weight: .heavy, design: .rounded))
                .foregroundColor(facts.number)
            Text(label)
                .font(.system(size: 13, weight: .semibold, design: .rounded))
                .foregroundColor(facts.label)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
    }
}

struct CircularView: View {
    let facts: WidgetFacts?

    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                Image(systemName: "flame.fill")
                    .font(.system(size: 12, weight: .bold))
                Text(facts.map { "\($0.streak)" } ?? "-")
                    .font(.system(size: 20, weight: .heavy, design: .rounded))
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
            }
            .opacity(facts?.stale == true ? 0.5 : 1)
        }
        .accessibilityLabel(facts.map { "\($0.streak) day streak" } ?? "Blueberry")
    }
}

struct RectangularView: View {
    let facts: WidgetFacts?

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            if let facts = facts {
                Label("\(facts.streak)-day streak", systemImage: "flame.fill")
                    .font(.system(size: 15, weight: .bold, design: .rounded))
                Text("\(facts.cardsDue) \(facts.cardsLabel)")
                    .font(.system(size: 13, weight: .medium, design: .rounded))
                Text("\(facts.focusMinutes) min focused today")
                    .font(.system(size: 13, weight: .medium, design: .rounded))
            } else {
                Text("Blueberry")
                    .font(.system(size: 15, weight: .bold, design: .rounded))
                Text("Open the app to see your streak.")
                    .font(.system(size: 13, weight: .medium, design: .rounded))
            }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .opacity(facts?.stale == true ? 0.5 : 1)
    }
}

struct InlineView: View {
    let facts: WidgetFacts?

    var body: some View {
        if let facts = facts {
            Label("\(facts.streak)-day streak, \(facts.cardsDue) due", systemImage: "flame.fill")
        } else {
            Text("Blueberry")
        }
    }
}

// MARK: Entry view

struct BlueberryWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: BlueberryEntry

    private var facts: WidgetFacts? { entry.data.map { WidgetFacts($0, at: entry.date) } }

    var body: some View {
        switch family {
        case .accessoryCircular:
            CircularView(facts: facts)
                .widgetURL(BlueberryRoute.pathway.url)
                .widgetBackground(Color.clear, padded: false)
        case .accessoryRectangular:
            RectangularView(facts: facts)
                .widgetURL(BlueberryRoute.focus.url)
                .widgetBackground(Color.clear, padded: false)
        case .accessoryInline:
            InlineView(facts: facts)
                .widgetURL(BlueberryRoute.pathway.url)
                .widgetBackground(Color.clear, padded: false)
        case .systemMedium:
            Group {
                if let facts = facts { MediumView(facts: facts) } else { EmptyStateView() }
            }
            .widgetURL(BlueberryRoute.pathway.url)
            .widgetBackground(Color.bbSky, padded: true)
        default:
            Group {
                if let facts = facts { SmallView(facts: facts) } else { EmptyStateView() }
            }
            .widgetURL(BlueberryRoute.pathway.url)
            .widgetBackground(Color.bbSky, padded: true)
        }
    }
}

extension View {
    /// iOS 17 wants the background through containerBackground (and adds the
    /// margins itself); iOS 16 takes a plain background and our own padding.
    @ViewBuilder
    func widgetBackground<Background: View>(_ background: Background, padded: Bool) -> some View {
        if #available(iOS 17.0, *) {
            containerBackground(for: .widget) { background }
        } else if padded {
            padding(16).frame(maxWidth: .infinity, maxHeight: .infinity).background(background)
        } else {
            self.background(background)
        }
    }
}

// MARK: Widget

struct BlueberryWidget: Widget {
    let kind = WidgetStore.widgetKind

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: BlueberryProvider()) { entry in
            BlueberryWidgetView(entry: entry)
        }
        .configurationDisplayName("Blueberry")
        .description("Your streak, cards due and focus time, with Bloom.")
        .supportedFamilies([
            .systemSmall,
            .systemMedium,
            .accessoryCircular,
            .accessoryRectangular,
            .accessoryInline,
        ])
    }
}

@main
struct BlueberryWidgetBundle: WidgetBundle {
    var body: some Widget {
        BlueberryWidget()
    }
}
