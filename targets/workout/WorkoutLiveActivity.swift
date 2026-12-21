import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

@main
struct HealthMaxxWorkoutBundle: WidgetBundle {
  var body: some Widget { WorkoutLiveActivity() }
}

struct WorkoutLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: WorkoutActivityAttributes.self) { context in
      VStack(alignment: .leading, spacing: 10) {
        HStack {
          Label(context.attributes.workoutName, systemImage: "dumbbell.fill")
            .font(.caption.weight(.semibold)).lineLimit(1)
          Spacer()
          if let date = context.state.restEndsAt {
            // System-rendered: counts down before this date, up after it, without JS ticks.
            Text(date, style: .timer).monospacedDigit().font(.title2.bold())
              .multilineTextAlignment(.trailing).frame(maxWidth: 110)
          }
        }
        HStack(alignment: .center, spacing: 12) {
          VStack(alignment: .leading, spacing: 3) {
            Text(context.state.exerciseName).font(.headline).lineLimit(2)
            Text(context.state.setLabel).font(.subheadline).foregroundStyle(.secondary)
            if !context.state.targetLabel.isEmpty {
              Text(context.state.targetLabel).font(.subheadline.weight(.semibold))
            }
          }
          Spacer(minLength: 0)
          if context.state.canLog {
            Button(intent: ConfirmWorkoutSetIntent(sessionID: context.attributes.sessionID,
                                                  actionID: context.state.actionID)) {
              Label("Log set", systemImage: "checkmark").font(.subheadline.bold())
            }.buttonStyle(.borderedProminent).tint(.mint).foregroundStyle(.black)
              .accessibilityLabel("Log suggested set: \(context.state.targetLabel)")
          } else {
            Link(destination: workoutURL(context.attributes.sessionID)) {
              Image(systemName: "arrow.up.right.circle.fill").font(.title2)
            }.accessibilityLabel("Open workout")
          }
        }
        if let message = context.state.message {
          Text(message).font(.caption).foregroundStyle(.secondary).lineLimit(2)
        } else if context.state.restEndsAt != nil {
          Text("Rest timer · continues counting after zero").font(.caption2).foregroundStyle(.secondary)
        }
      }
      .padding(16)
      .activityBackgroundTint(Color(red: 0.055, green: 0.09, blue: 0.08))
      .activitySystemActionForegroundColor(.mint)
      .foregroundStyle(.white)
      .widgetURL(workoutURL(context.attributes.sessionID))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Label("HealthMaxx", systemImage: "dumbbell.fill").font(.caption.bold()).foregroundStyle(.mint)
        }
        DynamicIslandExpandedRegion(.trailing) {
          if let date = context.state.restEndsAt {
            Text(date, style: .timer).monospacedDigit().frame(width: 80)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          HStack {
            VStack(alignment: .leading, spacing: 3) {
              Text(context.state.exerciseName).font(.headline).lineLimit(1)
              Text("\(context.state.setLabel) · \(context.state.targetLabel)").font(.caption).lineLimit(2)
              if let message = context.state.message { Text(message).font(.caption2).foregroundStyle(.secondary) }
            }
            Spacer()
            if context.state.canLog {
              Button("Log set", intent: ConfirmWorkoutSetIntent(sessionID: context.attributes.sessionID,
                                                               actionID: context.state.actionID))
                .buttonStyle(.borderedProminent).tint(.mint).foregroundStyle(.black)
            }
          }
        }
      } compactLeading: {
        Image(systemName: "dumbbell.fill").foregroundStyle(.mint)
      } compactTrailing: {
        if let date = context.state.restEndsAt {
          Text(date, style: .timer).monospacedDigit().frame(width: 48)
        } else { Image(systemName: "checkmark") }
      } minimal: {
        Image(systemName: "dumbbell.fill").foregroundStyle(.mint)
      }
      .widgetURL(workoutURL(context.attributes.sessionID))
    }
  }

  private func workoutURL(_ id: String) -> URL {
    URL(string: "healthmaxx://workout/active?id=\(id)")!
  }
}
