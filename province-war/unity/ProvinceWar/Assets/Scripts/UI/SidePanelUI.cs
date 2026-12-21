using UnityEngine;
using TMPro;
using ProvinceWar.Core.Models;

namespace ProvinceWar.UI
{
    /// <summary>
    /// Hiển thị thông tin một phe (tên tỉnh, viewers, lực).
    /// </summary>
    public class SidePanelUI : MonoBehaviour
    {
        [SerializeField] private TextMeshProUGUI regionNameText;
        [SerializeField] private TextMeshProUGUI viewersText;
        [SerializeField] private TextMeshProUGUI forceText;
        [SerializeField] private TextMeshProUGUI handicapText;

        public void UpdateSide(SideState side)
        {
            if (regionNameText != null)
                regionNameText.text = side.RegionName ?? "???";

            if (viewersText != null)
                viewersText.text = $"{side.ActiveViewers} viewers";

            if (forceText != null)
                forceText.text = $"Lực: {side.EffectiveForce:F0}";

            if (handicapText != null)
            {
                string handicapStr = side.Handicap > 0 ? $"×{side.Handicap:F2}" : "";
                handicapText.text = handicapStr;
            }
        }
    }
}