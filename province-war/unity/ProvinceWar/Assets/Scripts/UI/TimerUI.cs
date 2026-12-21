using UnityEngine;
using TMPro;
using ProvinceWar.Core.Models;

namespace ProvinceWar.UI
{
    /// <summary>
    /// Hiển thị thời gian và phase.
    /// </summary>
    public class TimerUI : MonoBehaviour
    {
        [SerializeField] private TextMeshProUGUI timerText;
        [SerializeField] private TextMeshProUGUI phaseText;

        public void UpdateTimer(int timeLeft, MatchPhase phase)
        {
            if (timerText != null)
            {
                int minutes = timeLeft / 60;
                int seconds = timeLeft % 60;
                timerText.text = $"{minutes:D2}:{seconds:D2}";
            }

            if (phaseText != null)
            {
                phaseText.text = GetPhaseDisplayName(phase);
            }
        }

        private string GetPhaseDisplayName(MatchPhase phase)
        {
            return phase switch
            {
                MatchPhase.Lobby => "SẢNH",
                MatchPhase.Countdown => "ĐẾM NGƯỢC",
                MatchPhase.Fighting => "CHIẾN ĐẤU",
                MatchPhase.Overtime => "HIỆP PHỤ",
                MatchPhase.Result => "KẾT QUẢ",
                _ => ""
            };
        }
    }
}