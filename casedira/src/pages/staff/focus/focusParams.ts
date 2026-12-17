import { defineParams, param } from '../../../url'
import { FOCUS_AREA_VIEWS } from '../../../forms/focusArea'

/** `/focus-areas?faView=retired`: which areas the list shows (the server filters: `GET /focus-areas?active=`). */
export const focusAreaParams = defineParams('focusAreas', {
  faView: param.oneOf(FOCUS_AREA_VIEWS, 'all'),
})
