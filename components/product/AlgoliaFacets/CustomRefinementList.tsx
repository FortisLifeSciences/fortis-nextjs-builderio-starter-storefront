import { useState } from 'react'

import { Add, ArrowForwardIos, CheckBox, CheckBoxOutlineBlank, Remove } from '@mui/icons-material'
import {
  Button,
  Checkbox,
  FormControlLabel,
  InputAdornment,
  TextField,
  useMediaQuery,
  SxProps,
  Box,
  Typography,
} from '@mui/material'
import { Theme, useTheme } from '@mui/material/styles'
import { useRefinementList } from 'react-instantsearch-hooks-web'

import { getFacetLabel } from '@/lib/helpers/facetMapping'

interface CustomRefinementListProps {
  attribute: string
  searchableAttributes: string[]
}

const INITIAL_VISIBLE_COUNT = 6

const style = {
  facetRow: {
    padding: '8px 0',
  },
  formControlLabel: {
    width: '100%',
    margin: 0,
    '& .MuiFormControlLabel-label': {
      fontFamily: 'Poppins',
      fontSize: '13.5px',
      lineHeight: '22px',
      color: '#5C5A70',
    },
    '&.item-selected .MuiFormControlLabel-label': {
      fontWeight: 600,
      color: '#1B1A24',
    },
  } as SxProps<Theme> | undefined,
  checkbox: {
    padding: '4px 8px 4px 0',
    color: '#C9C7D6',
    '& .MuiSvgIcon-root': {
      fontSize: '18px',
      borderRadius: '4px',
    },
    '&.Mui-checked': {
      color: '#30299A',
    },
  } as SxProps<Theme> | undefined,
  count: {
    fontFamily: 'Poppins',
    fontSize: '11.5px',
    lineHeight: '18px',
    color: '#8B8AA0',
    whiteSpace: 'nowrap',
  } as SxProps<Theme> | undefined,
  viewMore: {
    textTransform: 'none',
    color: '#30299A',
    fontFamily: 'Poppins',
    fontWeight: 600,
    fontSize: '12.5px',
    pl: 0,
    '&:hover': {
      backgroundColor: 'transparent',
      textDecoration: 'underline',
    },
  },
}

function CustomRefinementList({ attribute, searchableAttributes }: CustomRefinementListProps) {
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'))

  const isSearchable =
    isMobile && Array.isArray(searchableAttributes) && searchableAttributes.includes(attribute)

  const { items, refine, isShowingMore, canToggleShowMore, toggleShowMore } = useRefinementList({
    attribute,
    showMore: !isSearchable,
    limit: isSearchable ? 100 : INITIAL_VISIBLE_COUNT,
    showMoreLimit: 100, // useRefinementList sends only 20 values by default on "View More"
  })

  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)

  const normalizedQuery = query.trim().toLowerCase()
  const isSearching = isSearchable && normalizedQuery.length > 0

  const filteredItems = isSearching
    ? items.filter((item) => item.label.toLowerCase().includes(normalizedQuery))
    : items

  const visibleItems =
    isSearchable && !isSearching && !showAll
      ? filteredItems.slice(0, INITIAL_VISIBLE_COUNT)
      : filteredItems

  const showToggle = isSearchable
    ? !isSearching && items.length > INITIAL_VISIBLE_COUNT
    : canToggleShowMore
  const isExpanded = isSearchable ? showAll : isShowingMore
  const handleToggle = isSearchable ? () => setShowAll((prev) => !prev) : toggleShowMore

  return (
    <div>
      {/* Search Input (Mobile only) */}
      {isMobile && isSearchable && (
        <TextField
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search for ${getFacetLabel(attribute)}`}
          variant="standard"
          size="small"
          fullWidth
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <ArrowForwardIos fontSize="small" sx={{ color: 'rgb(90, 72, 251)' }} />
              </InputAdornment>
            ),
            disableUnderline: true,
            sx: {
              borderBottom: '1px solid',
              borderColor: 'rgb(90, 72, 251)',
              paddingBottom: '4px',
            },
          }}
          sx={{
            marginBottom: '8px',
            width: '100%',
            '& input': {
              padding: '8px 0',
              fontSize: '14px',
              fontWeight: 500,
              color: 'rgb(48, 41, 154)',
              '&::placeholder': {
                color: 'text.secondary',
              },
            },
            '& .MuiInput-root': {
              '&:before, &:after': {
                display: 'none',
              },
              '&:hover:not(.Mui-disabled):before': {
                display: 'none',
              },
            },
          }}
        />
      )}

      {/* Facet Items */}
      {visibleItems.map((item) => (
        <Box
          key={item.label}
          display="flex"
          alignItems="center"
          justifyContent="space-between"
          sx={{ width: '100%', ...style.facetRow }}
        >
          <FormControlLabel
            control={
              <Checkbox
                icon={<CheckBoxOutlineBlank />}
                checkedIcon={<CheckBox />}
                checked={item.isRefined}
                onChange={() => refine(item.value)}
                size="small"
                sx={style.checkbox}
                inputProps={
                  {
                    'aria-label': `${item.label} (${item.count})`,
                    'data-insights-filter': `${attribute}:${item.label}`,
                  } as React.InputHTMLAttributes<HTMLInputElement>
                }
                className="algolia-facet-label"
              />
            }
            label={item.label}
            className={item.isRefined ? 'item-selected' : undefined}
            sx={style.formControlLabel}
          />

          {/* Count */}
          <Typography component="span" sx={style.count}>
            {item.count}
          </Typography>
        </Box>
      ))}

      {showToggle && (
        <Button
          onClick={handleToggle}
          variant="text"
          sx={{ ...style.viewMore, marginTop: '8px' }}
          startIcon={isExpanded ? <Remove fontSize="small" /> : <Add fontSize="small" />}
        >
          {isExpanded ? 'View Less' : 'View More'}
        </Button>
      )}
    </div>
  )
}

export default CustomRefinementList
