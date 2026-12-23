// Spatial Prism Stage - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialprismstage

import android.app.Application
import com.gnrmadlab42.spatialprismstage.ui.SpatialMixerPanel
import com.gnrmadlab42.spatialprismstage.ui.SpatialStageScreen
import com.pico.spatial.ui.design.PicoTheme
import androidx.compose.ui.unit.dp
import com.pico.spatial.ui.foundation.dsl.DefaultWindowContainer
import com.pico.spatial.ui.foundation.dsl.Form
import com.pico.spatial.ui.foundation.dsl.WindowContainer
import com.pico.spatial.ui.foundation.dsl.WindowContainerSize
import com.pico.spatial.ui.foundation.dsl.WorldScale
import com.pico.spatial.ui.foundation.dsl.launch
import com.pico.spatial.ui.platform.resize.ContainerResizeType

/** Id of the main spatial stage panel (1600 x 900 dp). */
const val WINDOW_STAGE_ID = "spatial_prism_stage"

/** Id of the companion lighting / synth mixer panel (520 x 760 dp). */
const val WINDOW_MIXER_ID = "spatial_prism_mixer"

/**
 * Registers the two native PICO OS 6 Spatial WindowContainers:
 *  - [WINDOW_STAGE_ID]: the main 3D starfield, constellation and prism light-beam stage.
 *  - [WINDOW_MIXER_ID]: a companion panel for playback, tempo, palette, beams and safety settings.
 */
class SpatialPrismApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        launch {
            DefaultWindowContainer {
                PicoTheme {
                    SpatialStageScreen()
                }
            }

            WindowContainer(
                id = WINDOW_MIXER_ID,
                defaultSize = WindowContainerSize(520.dp, 760.dp),
                resizeType = ContainerResizeType.ContentSize,
                worldScale = WorldScale.Dynamic,
                form = Form.Planar,
                enableMaterialBackground = true,
            ) {
                PicoTheme {
                    SpatialMixerPanel()
                }
            }
        }
    }
}
